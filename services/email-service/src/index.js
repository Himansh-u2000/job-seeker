require('dotenv').config();
const express = require('express');
const helmet = require('helmet');
const cors = require('cors');
const winston = require('winston');

const app = express();
app.use(helmet());
app.use(cors());
app.use(express.json());

const logger = winston.createLogger({
  level: 'info',
  format: winston.format.json(),
  transports: [new winston.transports.Console()],
});

app.get('/health', (req, res) => res.json({ status: 'ok', service: 'email-service' }));

app.listen(3001, () => logger.info('Email service on port 3001'));
