import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, '../../../.env') });

import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import winston from 'winston';
import { notificationQueue, worker } from './notifier.js';

const app = express();
app.use(helmet());
app.use(cors());
app.use(express.json());

const logger = winston.createLogger({
  level: 'info',
  format: winston.format.json(),
  transports: [new winston.transports.Console()],
});

const validTypes = ['application', 'follow-up', 'reply', 'error', 'info'];

worker.on('failed', (job, err) => logger.error(`Job ${job?.id} failed:`, err.message));
worker.on('stalled', (jobId) => logger.warn(`Job ${jobId} stalled`));

app.get('/health', async (req, res) => {
  try {
    await notificationQueue.getJobCounts();
    res.json({ status: 'ok', service: 'notification-service', queue: 'connected' });
  } catch (err) {
    res.status(503).json({ status: 'error', service: 'notification-service', queue: 'disconnected', error: err.message });
  }
});

app.post('/notify', async (req, res) => {
  const { type, message, meta } = req.body;

  if (!type || !validTypes.includes(type)) {
    return res.status(400).json({ error: `Invalid type. Must be one of: ${validTypes.join(', ')}` });
  }
  if (!message || typeof message !== 'string' || message.trim().length === 0) {
    return res.status(400).json({ error: 'message is required and must be a non-empty string' });
  }

  const chatId = process.env.TELEGRAM_CHAT_ID;
  if (!chatId) {
    return res.status(400).json({ error: 'TELEGRAM_CHAT_ID not configured' });
  }

  try {
    const job = await notificationQueue.add('send-notification', { type, message, chatId, meta });
    return res.json({ queued: true, jobId: job.id });
  } catch (err) {
    logger.error('Notify enqueue error', err);
    return res.status(500).json({ error: err.message });
  }
});

app.listen(3002, () => logger.info('Notification service on port 3002'));
