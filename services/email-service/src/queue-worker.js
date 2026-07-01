import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, '../../../.env') });

import { Queue, Worker } from 'bullmq';
import nodemailer from 'nodemailer';
import winston from 'winston';
import { generateMessageId } from './threader.js';

const logger = winston.createLogger({
  level: 'info',
  format: winston.format.json(),
  transports: [new winston.transports.Console()],
});

const redisUrl = process.env.REDIS_URL || 'redis://redis:6379';
const emailQueue = new Queue('email-queue', { connection: { url: redisUrl } });

function createTransporter({ host, port, user, pass }) {
  return nodemailer.createTransport({
    host,
    port: parseInt(port, 10) || 587,
    secure: false,
    auth: { user, pass },
  });
}

function injectDisclosure(html, text) {
  const footerHtml = `
<div style="margin-top:24px; padding-top:12px; border-top:1px solid #e0e0e0; font-size:12px; color:#888;">
  <p>${process.env.DISCLOSURE_FOOTER}</p>
  <p>If you prefer not to receive automated outreach, please reply with "UNSUBSCRIBE".</p>
</div>`;
  const footerText = `\n---\n${process.env.DISCLOSURE_FOOTER}\nIf you prefer not to receive automated outreach, please reply with "UNSUBSCRIBE".`;

  const finalHtml = (html || '').trim() + footerHtml;
  const finalText = (text || '').trim() + footerText;
  return { html: finalHtml, text: finalText };
}

async function sendApplication(jobData) {
  const {
    fromEmail, fromPassword, smtpHost, smtpPort,
    toEmail, subject, htmlBody, textBody,
  } = jobData;

  if (!fromEmail || !fromPassword || !smtpHost || !toEmail || !subject) {
    throw new Error(`Missing required fields: fromEmail, fromPassword, smtpHost, toEmail, subject are all required`);
  }

  const { html, text } = injectDisclosure(htmlBody, textBody);
  const messageId = generateMessageId('jobseeker.local');

  const transporter = createTransporter({ host: smtpHost, port: smtpPort, user: fromEmail, pass: fromPassword });
  await transporter.sendMail({
    from: fromEmail,
    to: toEmail,
    subject,
    text,
    html,
    messageId,
    headers: { 'X-Application-Id': jobData.applicationId || '' },
  });

  logger.info(`Sent application to ${toEmail}`, { messageId });
  return { messageId, success: true };
}

const worker = new Worker(
  'email-queue',
  async (job) => {
    if (job.name === 'send-application') {
      return await sendApplication(job.data);
    }
    if (job.name === 'send-follow-up') {
      return await sendApplication(job.data);
    }
    logger.warn(`Unknown job name ${job.name}`);
    throw new Error(`Unknown job name: ${job.name}`);
  },
  {
    connection: { url: redisUrl },
    settings: {
      stalledInterval: 30000,
      maxStalledCount: 3,
    },
  }
);

worker.on('error', (err) => logger.error('Email worker Redis error:', err.message));
worker.on('failed', (job, err) => logger.error(`Email job ${job?.id} failed:`, err.message));
worker.on('stalled', (jobId) => logger.warn(`Email job ${jobId} stalled`));

export { emailQueue, worker };
