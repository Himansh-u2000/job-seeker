// Notifier queue worker using BullMQ

const { Queue, Worker } = require('bullmq');
const telegramBot = require('./bot');
const winston = require('winston');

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
    try {
      const target = chatId || process.env.TELEGRAM_CHAT_ID;
      if (!target || !telegramBot) return { sent: false, reason: 'no-bot' };
      const sent = await telegramBot.sendMessage(target, `[${type}] ${message}`);
      logger.info(`Telegram notification sent: ${type}`);
      return { sent: true, messageId: sent.message_id };
    } catch (err) {
      logger.error('Telegram send failed', err);
      throw err;
    }
  },
  { connection: { url: redisUrl } }
);

module.exports = { notificationQueue, worker };
