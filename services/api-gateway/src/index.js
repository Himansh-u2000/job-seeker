import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';
import express from 'express';
import mongoose from 'mongoose';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import { Queue } from 'bullmq';
import cron from 'node-cron';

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

// Stats (dashboard) — enhanced with detailed counts
app.get('/api/v1/stats', async (req, res) => {
  try {
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const [totalJobs, applied, replies, followUps, hired, companies, contacts, jobsToday] = await Promise.all([
      Job.countDocuments(),
      Application.countDocuments({ status: { $in: ['sent', 'replied', 'followed_up'] } }),
      Application.countDocuments({ status: 'replied' }),
      Application.countDocuments({ status: 'followed_up' }),
      Application.countDocuments({ status: 'hired' }),
      Company.countDocuments(),
      Contact.countDocuments(),
      Job.countDocuments({ scrapedAt: { $gte: today } }),
    ]);

    res.json({
      jobsFound: totalJobs,
      jobsToday,
      applied,
      replies,
      followUps,
      hired,
      companiesEnriched: companies,
      contactsFound: contacts,
    });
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

    const emailSubject = `Application for ${job.title} at ${company?.name || 'your company'}`;

    const application = await Application.create({
      userId: user._id,
      jobId: job._id,
      contactId: contact?._id,
      status: 'sent',
      emailSubject,
      toEmail,
    });

    await emailQueue.add('send-application', {
      fromEmail,
      fromPassword,
      smtpHost,
      smtpPort,
      toEmail,
      subject: emailSubject,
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

// ---------- Scraping ----------
const SCRAPER_URL = process.env.SCRAPER_URL || 'http://scraper-service:8000';

// Global scraping state — persists across requests so UI can always check
const scrapeState = {
  isScraping: false,
  startedAt: null,
  lastResult: null,
  error: null,
};

// Manual scrape trigger
app.post('/api/v1/scrape', async (req, res) => {
  if (scrapeState.isScraping) {
    return res.status(409).json({ error: 'Scraping already in progress', startedAt: scrapeState.startedAt });
  }

  scrapeState.isScraping = true;
  scrapeState.startedAt = new Date();
  scrapeState.error = null;
  scrapeState.lastResult = null;

  try {
    const user = await User.findOne();
    const keywords = user?.parsedResume?.keywords?.length
      ? user.parsedResume.keywords
      : user?.jobFilters?.priorityKeywords?.length
        ? user.jobFilters.priorityKeywords
        : ['software engineer', 'full stack', 'frontend', 'backend'];
    const locations = user?.parsedResume?.targetLocations?.length
      ? user.parsedResume.targetLocations
      : ['bangalore', 'pune', 'mumbai', 'hyderabad', 'remote'];
    const dailyTarget = user?.settings?.dailyTarget || parseInt(process.env.DAILY_JOB_TARGET, 10) || 15;

    // Call scraper service
    const scraperRes = await fetch(`${SCRAPER_URL}/scrape`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        keywords,
        locations,
        remote: user?.jobFilters?.remoteAllowed !== false,
        india_only: user?.jobFilters?.indiaOnly !== false,
        daily_target: dailyTarget,
        enrich_contacts: true,
      }),
      signal: AbortSignal.timeout(180000),
    });

    if (!scraperRes.ok) {
      const errText = await scraperRes.text();
      scrapeState.isScraping = false;
      scrapeState.error = `Scraper service error: ${errText}`;
      return res.status(502).json({ error: scrapeState.error });
    }

    const data = await scraperRes.json();
    const jobs = data.jobs || [];

    // Save jobs to MongoDB
    let saved = 0;
    let duplicates = 0;
    for (const job of jobs) {
      try {
        let company = null;
        if (job.company) {
          company = await Company.findOneAndUpdate(
            { name: job.company },
            { $setOnInsert: { name: job.company } },
            { upsert: true, new: true }
          );
        }

        const existing = job.sourceUrl ? await Job.findOne({ sourceUrl: job.sourceUrl }) : null;
        if (existing) {
          duplicates++;
          continue;
        }

        await Job.create({
          userId: user?._id || new mongoose.Types.ObjectId(),
          companyId: company?._id,
          title: job.title,
          description: job.description,
          source: job.source === 'xcom' ? 'xcom' : job.source,
          sourceUrl: job.sourceUrl,
          location: job.location,
          postedDate: job.postedDate ? new Date(job.postedDate) : undefined,
          scrapedAt: new Date(),
          status: 'new',
          score: job.score || 0,
        });
        saved++;

        if (job.contacts?.length) {
          for (const c of job.contacts) {
            if (!c.email) continue;
            try {
              const contactCompany = company || await Company.findOne({ name: job.company });
              if (!contactCompany) continue;
              await Contact.findOneAndUpdate(
                { email: c.email, companyId: contactCompany._id },
                {
                  $setOnInsert: {
                    companyId: contactCompany._id,
                    name: c.name,
                    role: c.role,
                    email: c.email,
                    emailStatus: c.emailStatus || 'pending',
                    source: c.source || 'scraped',
                  },
                },
                { upsert: true }
              );
            } catch (e) {}
          }
        }
      } catch (e) {}
    }

    const result = {
      ok: true,
      totalScraped: data.total_scraped,
      uniqueJobs: data.unique_jobs,
      saved,
      duplicates,
      enrichedContacts: data.enriched_contacts,
      completedAt: new Date().toISOString(),
    };

    scrapeState.lastResult = result;
    scrapeState.isScraping = false;

    await ActivityLog.create({
      userId: user?._id,
      type: 'scrape',
      message: `Scraped ${data.total_scraped} jobs, saved ${saved} new, ${duplicates} duplicates skipped`,
      meta: result,
    });

    res.json(result);
  } catch (err) {
    scrapeState.isScraping = false;
    scrapeState.error = err.message;
    res.status(500).json({ error: err.message });
  }
});

// Scrape status — always returns current state
app.get('/api/v1/scrape/status', async (req, res) => {
  try {
    const lastScrape = await ActivityLog.findOne({ type: 'scrape' }).sort({ createdAt: -1 });
    const jobCount = await Job.countDocuments();
    const todayStart = new Date();
    todayStart.setHours(0, 0, 0, 0);
    const jobsToday = await Job.countDocuments({ scrapedAt: { $gte: todayStart } });

    res.json({
      isScraping: scrapeState.isScraping,
      startedAt: scrapeState.startedAt,
      lastResult: scrapeState.lastResult,
      error: scrapeState.error,
      lastScrape: lastScrape
        ? { message: lastScrape.message, meta: lastScrape.meta, createdAt: lastScrape.createdAt }
        : null,
      totalJobs: jobCount,
      jobsToday,
    });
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

// Applications: get single application with email content
app.get('/api/v1/applications/:id', async (req, res) => {
  try {
    const app = await Application.findById(req.params.id)
      .populate('jobId', 'title company location source')
      .populate('contactId', 'name email role');
    if (!app) return res.status(404).json({ error: 'Application not found' });
    res.json({ application: app });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Companies — list with contact counts
app.get('/api/v1/companies', async (req, res) => {
  try {
    const { search, limit = 50, skip = 0 } = req.query;
    const filter = {};
    if (search) {
      filter.$or = [
        { name: { $regex: search, $options: 'i' } },
        { domain: { $regex: search, $options: 'i' } },
        { industry: { $regex: search, $options: 'i' } },
      ];
    }

    const companies = await Company.find(filter)
      .sort({ updatedAt: -1 })
      .limit(Number(limit))
      .skip(Number(skip))
      .lean();

    // Enrich with contact and job counts
    const enriched = await Promise.all(
      companies.map(async (c) => {
        const [contactCount, verifiedEmails, jobCount] = await Promise.all([
          Contact.countDocuments({ companyId: c._id }),
          Contact.countDocuments({ companyId: c._id, emailStatus: 'verified' }),
          Job.countDocuments({ companyId: c._id }),
        ]);
        return {
          ...c,
          contactCount,
          verifiedEmailCount: verifiedEmails,
          jobCount,
        };
      })
    );

    const total = await Company.countDocuments(filter);
    res.json({ companies: enriched, total });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Companies: get contacts for a specific company
app.get('/api/v1/companies/:id/contacts', async (req, res) => {
  try {
    const contacts = await Contact.find({ companyId: req.params.id }).sort({ createdAt: -1 });
    res.json({ contacts });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Emails — list sent emails with subject, recipient, status
app.get('/api/v1/emails', async (req, res) => {
  try {
    const { limit = 50, skip = 0 } = req.query;
    const emails = await Application.find({ emailSubject: { $exists: true, $ne: null } })
      .populate('jobId', 'title company')
      .sort({ sentAt: -1 })
      .limit(Number(limit))
      .skip(Number(skip))
      .lean();
    const total = await Application.countDocuments({ emailSubject: { $exists: true, $ne: null } });
    res.json({ emails, total });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Settings: Resume upload — saves raw text, calls AI for parsing, auto-fills preferences
app.post('/api/v1/settings/resume', async (req, res) => {
  try {
    const { rawText, userId } = req.body;
    if (!rawText) return res.status(400).json({ error: 'rawText is required' });

    const uid = userId || (await User.findOne().select('_id'))?._id || new mongoose.Types.ObjectId();

    // Save raw text first
    await User.findByIdAndUpdate(
      uid,
      { $set: { 'baseResume.rawText': rawText } },
      { upsert: true, new: true, setDefaultsOnInsert: true }
    );

    // Try AI parsing, fall back to regex if service is down
    let parsed = null;
    try {
      const aiRes = await fetch('http://ai-service:8001/parse-resume', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ resume_text: rawText }),
        signal: AbortSignal.timeout(15000),
      });
      const aiData = await aiRes.json();
      parsed = aiData.parsed || null;
    } catch (aiErr) {
      console.warn('AI parse failed, using regex fallback:', aiErr.message);
      parsed = regexParseResume(rawText);
    }

    // If AI returned an error field, also use fallback
    if (parsed && parsed.error) {
      console.warn('AI parse returned error, using regex fallback:', parsed.error);
      parsed = regexParseResume(rawText);
    }

    if (!parsed) parsed = regexParseResume(rawText);

    // Save parsed resume + auto-fill preferences
    const update = {
      'parsedResume.skills': parsed.skills || [],
      'parsedResume.experienceYears': parsed.experienceYears || 0,
      'parsedResume.targetRoles': parsed.targetRoles || [],
      'parsedResume.targetLocations': parsed.targetLocations || [],
      'parsedResume.salaryExpectation': parsed.salaryExpectation || '',
      'parsedResume.keywords': parsed.keywords || [],
      'parsedResume.parsedAt': new Date(),
    };

    // Auto-fill jobFilters from parsed resume
    if (parsed.keywords?.length) {
      update['jobFilters.priorityKeywords'] = parsed.keywords;
    }
    if (parsed.salaryExpectation) {
      const salaryNum = parseInt(parsed.salaryExpectation, 10);
      if (!isNaN(salaryNum) && salaryNum > 0) {
        update['jobFilters.minSalaryLPA'] = salaryNum;
      }
    }
    if (parsed.targetLocations?.length) {
      update['locationPriority'] = {
        tier1: parsed.targetLocations.slice(0, 3),
        tier2: parsed.targetLocations.slice(3, 6),
        tier3: parsed.targetLocations.slice(6),
      };
    }

    const user = await User.findByIdAndUpdate(uid, { $set: update }, { new: true });

    await ActivityLog.create({
      userId: uid,
      type: 'enrich',
      message: `Resume parsed: ${(parsed.skills || []).length} skills, ${(parsed.keywords || []).length} keywords`,
      meta: { parsed },
    });

    res.json({ ok: true, userId: user._id, parsedResume: user.parsedResume, autoFilled: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Resume: Get current parsed resume
app.get('/api/v1/resume', async (req, res) => {
  try {
    const user = await User.findOne().select('baseResume parsedResume jobFilters locationPriority');
    if (!user) return res.json({ baseResume: null, parsedResume: null });
    res.json({
      baseResume: user.baseResume || {},
      parsedResume: user.parsedResume || {},
      jobFilters: user.jobFilters || {},
      locationPriority: user.locationPriority || {},
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Regex-based fallback resume parser (used when AI service is unavailable)
function regexParseResume(text) {
  const lower = text.toLowerCase();

  // Common tech skills
  const knownSkills = [
    'javascript','typescript','python','java','c++','c#','go','golang','rust','ruby','php',
    'react','reactjs','angular','vue','vuejs','next.js','nextjs','node.js','nodejs','express',
    'fastapi','django','flask','spring','springboot','spring boot',
    'mongodb','mysql','postgresql','postgres','redis','elasticsearch','dynamodb','cassandra',
    'aws','gcp','google cloud','azure','docker','kubernetes','k8s','terraform','ansible',
    'machine learning','ml','deep learning','dl','nlp','natural language processing',
    'ai','artificial intelligence','genai','generative ai','llm','large language model',
    'rag','retrieval augmented generation','langchain','llamaindex',
    'tensorflow','pytorch','keras','scikit-learn','pandas','numpy',
    'git','github','gitlab','ci/cd','jenkins','github actions',
    'html','css','sass','tailwind','bootstrap',
    'graphql','rest','restful','api','microservices',
    'linux','bash','shell scripting',
    'figma','ui/ux','design',
  ];

  const foundSkills = [];
  for (const skill of knownSkills) {
    if (lower.includes(skill)) {
      foundSkills.push(skill);
    }
  }

  // Experience years
  let experienceYears = 0;
  const expMatch = text.match(/(\d+)\+?\s*(?:years?|yrs?)\s*(?:of)?\s*(?:experience)?/i);
  if (expMatch) experienceYears = parseInt(expMatch[1], 10);

  // Target roles
  const rolePatterns = [
    'software engineer','software developer','full stack','fullstack','frontend','front-end',
    'backend','back-end','data scientist','data engineer','data analyst','ml engineer',
    'machine learning engineer','ai engineer','devops','sre','site reliability',
    'product manager','project manager','tech lead','engineering manager',
    'mobile developer','ios developer','android developer','flutter developer',
    'cloud engineer','platform engineer','solutions architect',
  ];
  const foundRoles = [];
  for (const role of rolePatterns) {
    if (lower.includes(role)) foundRoles.push(role);
  }

  // Locations (Indian cities + remote)
  const cities = [
    'bangalore','bengaluru','mumbai','pune','hyderabad','chennai','delhi','noida','gurgaon',
    'gurugram','kolkata','ahmedabad','jaipur','lucknow','chandigarh','kochi','coimbatore',
    'indore','bhopal','visakhapatnam','vijayawada','nagpur','surat','rajkot',
    'remote','work from home','wfh','hybrid',
  ];
  const foundLocations = [];
  for (const city of cities) {
    if (lower.includes(city)) foundLocations.push(city);
  }

  // Salary expectation
  let salaryExpectation = '';
  const salaryMatch = text.match(/(\d+)\s*(?:lpa|lakhs?|l)/i);
  if (salaryMatch) salaryExpectation = `${salaryMatch[1]} LPA`;

  // Keywords = skills + roles combined
  const keywords = [...new Set([...foundSkills, ...foundRoles])];

  return {
    skills: foundSkills,
    experienceYears,
    targetRoles: foundRoles,
    targetLocations: foundLocations,
    salaryExpectation,
    keywords,
  };
}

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

// ---------- Cron: Daily Scraping ----------
const SCRAPE_CRON = process.env.SCRAPE_CRON || '0 9 * * *'; // default: 9 AM daily

cron.schedule(SCRAPE_CRON, async () => {
  console.log(`[Cron] Running daily scrape at ${new Date().toISOString()}`);
  try {
    const user = await User.findOne();
    const keywords = user?.parsedResume?.keywords?.length
      ? user.parsedResume.keywords
      : user?.jobFilters?.priorityKeywords?.length
        ? user.jobFilters.priorityKeywords
        : ['software engineer', 'full stack'];
    const locations = user?.parsedResume?.targetLocations?.length
      ? user.parsedResume.targetLocations
      : ['bangalore', 'pune', 'mumbai', 'remote'];
    const dailyTarget = user?.settings?.dailyTarget || parseInt(process.env.DAILY_JOB_TARGET, 10) || 15;

    const scraperRes = await fetch(`${SCRAPER_URL}/scrape`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        keywords,
        locations,
        remote: true,
        india_only: true,
        daily_target: dailyTarget,
        enrich_contacts: true,
      }),
      signal: AbortSignal.timeout(120000),
    });

    if (!scraperRes.ok) {
      console.error(`[Cron] Scraper returned ${scraperRes.status}`);
      return;
    }

    const data = await scraperRes.json();
    const jobs = data.jobs || [];
    let saved = 0;

    for (const job of jobs) {
      try {
        let company = null;
        if (job.company) {
          company = await Company.findOneAndUpdate(
            { name: job.company },
            { $setOnInsert: { name: job.company } },
            { upsert: true, new: true }
          );
        }

        const existing = job.sourceUrl ? await Job.findOne({ sourceUrl: job.sourceUrl }) : null;
        if (existing) continue;

        await Job.create({
          userId: user?._id || new mongoose.Types.ObjectId(),
          companyId: company?._id,
          title: job.title,
          description: job.description,
          source: job.source === 'xcom' ? 'xcom' : job.source,
          sourceUrl: job.sourceUrl,
          location: job.location,
          postedDate: job.postedDate ? new Date(job.postedDate) : undefined,
          scrapedAt: new Date(),
          status: 'new',
          score: job.score || 0,
        });
        saved++;

        if (job.contacts?.length) {
          for (const c of job.contacts) {
            if (!c.email) continue;
            const contactCompany = company || await Company.findOne({ name: job.company });
            if (!contactCompany) continue;
            await Contact.findOneAndUpdate(
              { email: c.email, companyId: contactCompany._id },
              {
                $setOnInsert: {
                  companyId: contactCompany._id,
                  name: c.name,
                  role: c.role,
                  email: c.email,
                  emailStatus: c.emailStatus || 'pending',
                  source: c.source || 'scraped',
                },
              },
              { upsert: true }
            );
          }
        }
      } catch (e) { /* skip */ }
    }

    console.log(`[Cron] Scrape complete: ${data.total_scraped} scraped, ${saved} saved`);

    if (user?._id) {
      await ActivityLog.create({
        userId: user._id,
        type: 'scrape',
        message: `[Cron] Daily scrape: ${data.total_scraped} scraped, ${saved} saved`,
        meta: { totalScraped: data.total_scraped, saved, enrichedContacts: data.enriched_contacts },
      });
    }

    // Notify via Telegram if enabled
    if (user?.settings?.telegramNotify && user?.telegramChatId) {
      await notificationQueue.add('send-notification', {
        type: 'scrape',
        message: `Daily scrape complete: ${saved} new jobs found`,
        chatId: user.telegramChatId,
      });
    }
  } catch (err) {
    console.error(`[Cron] Scrape failed:`, err.message);
  }
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`API Gateway on port ${PORT}`));
