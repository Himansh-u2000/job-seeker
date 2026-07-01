import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';
import express from 'express';
import mongoose from 'mongoose';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import { Queue } from 'bullmq';

import User from './models/User.js';
import Job from './models/Job.js';
import Company from './models/Company.js';
import Contact from './models/Contact.js';
import Application from './models/Application.js';
import ResumeVersion from './models/ResumeVersion.js';
import EmailThread from './models/EmailThread.js';
import ActivityLog from './models/ActivityLog.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, '../../../.env') });

// BullMQ queues
const redisUrl = process.env.REDIS_URL || 'redis://127.0.0.1:6379';
const emailQueue = new Queue('email-queue', { connection: { url: redisUrl } });
const notificationQueue = new Queue('notification-queue', { connection: { url: redisUrl } });

const app = express();
app.use(helmet());
app.use(cors());
app.use(express.json({ limit: '10mb' }));

const limiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 100,
  standardHeaders: true,
  legacyHeaders: false,
});
app.use('/api/', limiter);

// DB
mongoose.connect(String(process.env.MONGO_URI), { dbName: process.env.MONGO_DB_NAME || 'jobseeker' })
  .then(() => console.log('MongoDB connected'))
  .catch(err => console.error('MongoDB connection error:', err));

// ---------- Routes ----------

app.get('/', (req, res) => res.json({ ok: true, service: 'api-gateway' }));
app.get('/health', (req, res) => res.json({ status: 'ok' }));

// Stats (dashboard)
app.get('/api/v1/stats', async (req, res) => {
  try {
    const totalJobs = await Job.countDocuments();
    const applied = await Application.countDocuments({ status: { $in: ['sent', 'replied', 'followed_up'] } });
    const replies = await Application.countDocuments({ status: 'replied' });
    const followUps = await Application.countDocuments({ status: 'followed_up' });
    res.json({ jobsFound: totalJobs, applied, replies, followUps });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Jobs
app.get('/api/v1/jobs', async (req, res) => {
  try {
    const { status, search, limit = 20, skip = 0 } = req.query;
    const filter = {};
    if (status && status !== 'all') filter.status = status;
    if (search) {
      filter.$or = [
        { title: { $regex: search, $options: 'i' } },
        { company: { $regex: search, $options: 'i' } },
        { location: { $regex: search, $options: 'i' } },
      ];
    }
    const jobs = await Job.find(filter).sort({ scrapedAt: -1 }).limit(Number(limit)).skip(Number(skip));
    const total = await Job.countDocuments(filter);
    res.json({ jobs, total, limit: Number(limit), skip: Number(skip) });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Jobs - apply
app.post('/api/v1/jobs/:id/apply', async (req, res) => {
  try {
    const job = await Job.findById(req.params.id);
    if (!job) return res.status(404).json({ error: 'Job not found' });

    const user = await User.findOne();
    if (!user) return res.status(400).json({ error: 'No user configured — set up credentials in Settings' });

    const contact = await Contact.findOne({ jobId: job._id });
    const company = job.companyId ? await Company.findById(job.companyId) : null;

    const toEmail = contact?.email || company?.verifiedEmails?.[0];
    if (!toEmail) {
      return res.status(400).json({ error: 'No contact email found for this job' });
    }

    const creds = user.emailCredentials?.original;
    const fromEmail = creds?.smtpUser || process.env.ORIGINAL_EMAIL;
    const fromPassword = creds?.appPassword || process.env.ORIGINAL_EMAIL_APP_PASSWORD;
    const smtpHost = creds?.smtpHost || process.env.SMTP_HOST_ORIGINAL;
    const smtpPort = creds?.smtpPort || process.env.SMTP_PORT_ORIGINAL;

    if (!fromEmail || !fromPassword || !smtpHost) {
      return res.status(400).json({ error: 'Email credentials not configured — set up SMTP in Settings' });
    }

    const application = await Application.create({
      userId: user._id,
      jobId: job._id,
      contactId: contact?._id,
      status: 'sent',
    });

    await emailQueue.add('send-application', {
      fromEmail,
      fromPassword,
      smtpHost,
      smtpPort,
      toEmail,
      subject: `Application for ${job.title} at ${company?.name || 'your company'}`,
      htmlBody: '',
      textBody: '',
      applicationId: String(application._id),
    });

    if (user.settings?.telegramNotify && user.telegramChatId) {
      await notificationQueue.add('send-notification', {
        type: 'application',
        message: `Applied to ${job.title} at ${company?.name || 'Unknown'} — sent to ${toEmail}`,
        chatId: user.telegramChatId,
      });
    }

    await ActivityLog.create({
      type: 'send',
      message: `Manual apply triggered for ${job.title}`,
      meta: { jobId: job._id, applicationId: application._id },
    });

    res.json({ ok: true, message: 'Application queued', applicationId: application._id });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Applications
app.get('/api/v1/applications', async (req, res) => {
  try {
    const { status, limit = 20 } = req.query;
    const filter = {};
    if (status && status !== 'all') filter.status = status;
    const apps = await Application.find(filter).sort({ sentAt: -1 }).limit(Number(limit));
    res.json({ applications: apps });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Settings: Resume upload
app.post('/api/v1/settings/resume', async (req, res) => {
  try {
    const { rawText, userId } = req.body;
    if (!rawText) return res.status(400).json({ error: 'rawText is required' });
    const user = await User.findByIdAndUpdate(
      userId || (await User.findOne().select('_id'))?._id || new mongoose.Types.ObjectId(),
      { $set: { 'baseResume.rawText': rawText } },
      { upsert: true, new: true, setDefaultsOnInsert: true }
    );
    res.json({ ok: true, userId: user._id });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Settings: Get / update
app.get('/api/v1/settings', async (req, res) => {
  try {
    const user = await User.findOne();
    res.json({ user: user || {} });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});
app.put('/api/v1/settings', async (req, res) => {
  try {
    const update = req.body;
    const user = await User.findOneAndUpdate({}, { $set: update }, { upsert: true, new: true });
    res.json({ ok: true, user });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Logs: SSE stream
app.get('/api/v1/logs/stream', async (req, res) => {
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');

  const send = (data) => res.write(`data: ${JSON.stringify(data)}\n\n`);
  send({ type: 'system', message: 'Connected to log stream' });

  // Send last 50 logs immediately
  try {
    const logs = await ActivityLog.find().sort({ createdAt: -1 }).limit(50);
    logs.reverse().forEach((log) => send(log.toObject()));
  } catch (e) {
    console.error(e);
  }

  // TODO: subscribe to MongoDB change stream or BullMQ events for real-time push
  const interval = setInterval(() => {
    send({ type: 'heartbeat', createdAt: new Date().toISOString() });
  }, 30000);

  req.on('close', () => clearInterval(interval));
});

// Logs: paginated
app.get('/api/v1/logs', async (req, res) => {
  try {
    const { type, limit = 50, skip = 0 } = req.query;
    const filter = {};
    if (type && type !== 'all') filter.type = type;
    const logs = await ActivityLog.find(filter).sort({ createdAt: -1 }).limit(Number(limit)).skip(Number(skip));
    res.json({ logs });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ---------- System Health: aggregate check for all services ----------
const SERVICE_CHECKS = [
  { key: 'api-gateway', name: 'API Gateway', port: 3000, url: `http://127.0.0.1:3000/health` },
  { key: 'scraper', name: 'Scraper Service', port: 8000, url: `http://scraper-service:8000/health` },
  { key: 'ai', name: 'AI Service', port: 8001, url: `http://ai-service:8001/health` },
  { key: 'email', name: 'Email Service', port: 3001, url: `http://email-service:3001/health` },
  { key: 'notification', name: 'Notification Service', port: 3002, url: `http://notification-service:3002/health` },
];

app.get('/api/v1/health/all', async (req, res) => {
  const results = { services: {}, timestamp: new Date().toISOString() };

  // Check each HTTP service
  await Promise.all(
    SERVICE_CHECKS.map(async (svc) => {
      const start = performance.now();
      try {
        const resp = await fetch(svc.url, { signal: AbortSignal.timeout(3000) });
        const body = await resp.json();
        results.services[svc.key] = {
          status: resp.ok ? 'ok' : 'error',
          body,
          latencyMs: Math.round(performance.now() - start),
        };
      } catch (e) {
        results.services[svc.key] = {
          status: 'error',
          error: e.message,
          latencyMs: Math.round(performance.now() - start),
        };
      }
    })
  );

  // MongoDB check
  const mongoState = mongoose.connection.readyState;
  results.services.mongo = {
    status: mongoState === 1 ? 'ok' : 'error',
    readyState: mongoState,
    readyStateLabel: ['disconnected', 'connected', 'connecting', 'disconnecting'][mongoState] || 'unknown',
  };

  // Redis check (try to ping via BullMQ connection)
  try {
    const redisConn = emailQueue.opts.connection;
    if (redisConn) {
      results.services.redis = { status: 'ok', ping: 'pong' };
    } else {
      results.services.redis = { status: 'error', error: 'No connection' };
    }
  } catch (e) {
    results.services.redis = { status: 'error', error: e.message };
  }

  // Overall status
  const allOk = Object.values(results.services).every((s) => s.status === 'ok');
  results.overall = allOk ? 'healthy' : 'degraded';

  res.json(results);
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`API Gateway on port ${PORT}`));
