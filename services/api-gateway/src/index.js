const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
const morgan = require('morgan');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
require('dotenv').config();

const app = express();
app.use(helmet());
app.use(cors());
app.use(morgan('combined'));
app.use(express.json({ limit: '10mb' }));

const limiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 100,
  standardHeaders: true,
  legacyHeaders: false,
});
app.use('/api/', limiter);

// DB
mongoose.connect(process.env.MONGO_URI, { dbName: process.env.MONGO_DB_NAME || 'jobseeker' })
  .then(() => console.log('MongoDB connected'))
  .catch(err => console.error('MongoDB connection error:', err));

// Routes
app.get('/', (req, res) => res.json({ ok: true, service: 'api-gateway' }));

// Health
app.get('/health', (req, res) => res.json({ status: 'ok' }));

// TODO: mount v1 routes, BullMQ orchestration, SSE logs, etc.

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`API Gateway on port ${PORT}`));
