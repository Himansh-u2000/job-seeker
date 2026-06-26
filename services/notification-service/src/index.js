import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';
import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import winston from 'winston';
import bot from './bot.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, '../../../.env') });

const app = express();
app.use(helmet());
app.use(cors());
app.use(express.json());

const logger = winston.createLogger({
  level: 'info',
  format: winston.format.json(),
  transports: [new winston.transports.Console()],
});

app.get('/health', (req, res) => res.json({ status: 'ok', service: 'notification-service' }));

// POST /notify to enqueue a notification
app.post('/notify', async (req, res) => {
  const { type, message, meta } = req.body;
  try {
    const chatId = process.env.TELEGRAM_CHAT_ID;
    if (!chatId) {
      return res.status(400).json({ error: 'TELEGRAM_CHAT_ID not configured' });
    }
    const sent = await bot.sendMessage(chatId, `[${type}] ${message}`);
    return res.json({ sent: true, messageId: sent.message_id });
  } catch (err) {
    logger.error('Notify error', err);
    return res.status(500).json({ error: err.message });
  }
});

app.listen(3002, () => logger.info('Notification service on port 3002'));
