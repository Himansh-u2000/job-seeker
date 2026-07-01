import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, '../../../.env') });

import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import winston from 'winston';
import { emailQueue, worker } from './queue-worker.js';

const app = express();
app.use(helmet());
app.use(cors());
app.use(express.json());

const logger = winston.createLogger({
  level: 'info',
  format: winston.format.json(),
  transports: [new winston.transports.Console()],
});

worker.on('failed', (job, err) => logger.error(`Email job ${job?.id} failed:`, err.message));
worker.on('stalled', (jobId) => logger.warn(`Email job ${jobId} stalled`));

app.get('/health', async (req, res) => {
  try {
    await emailQueue.getJobCounts();
    res.json({ status: 'ok', service: 'email-service', queue: 'connected' });
  } catch (err) {
    res.status(503).json({ status: 'error', service: 'email-service', queue: 'disconnected', error: err.message });
  }
});

app.listen(3001, () => logger.info('Email service on port 3001'));
