import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, '../../../.env') });

import { Queue, Worker } from 'bullmq';
import telegramBot from './bot.js';
import winston from 'winston';

const logger = winston.createLogger({
  level: 'info',
  format: winston.format.json(),
  transports: [new winston.transports.Console()],
});

const redisUrl = process.env.REDIS_URL || 'redis://redis:6379';
const notificationQueue = new Queue('notification-queue', { connection: { url: redisUrl } });

const worker = new Worker(
  'notification-queue',
  async (job) => {
    const { type, message, chatId } = job.data;

    const target = chatId || process.env.TELEGRAM_CHAT_ID;
    if (!target) {
      throw new Error('No chat ID provided and TELEGRAM_CHAT_ID not configured');
    }
    if (!telegramBot || typeof telegramBot.sendMessage !== 'function') {
      throw new Error('Telegram bot not initialized — check TELEGRAM_BOT_TOKEN');
    }

    try {
      const sent = await telegramBot.sendMessage(target, `[${type}] ${message}`);
      logger.info(`Telegram notification sent: ${type}`, { jobId: job.id, messageId: sent.message_id });
      return { sent: true, messageId: sent.message_id };
    } catch (err) {
      logger.error('Telegram send failed', { jobId: job.id, error: err.message });
      throw err;
    }
  },
  {
    connection: { url: redisUrl },
    settings: {
      stalledInterval: 30000,
      maxStalledCount: 3,
    },
    limiter: {
      max: 30,
      duration: 1000,
    },
  }
);

worker.on('error', (err) => logger.error('Notification worker Redis error:', err.message));
worker.on('failed', (job, err) => logger.error(`Notification job ${job?.id} failed:`, err.message));
worker.on('stalled', (jobId) => logger.warn(`Notification job ${jobId} stalled`));

export { notificationQueue, worker };
