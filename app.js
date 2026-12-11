// app.js
const express = require('express');
const cors = require('cors');
const prisma = require('./config/db');
const authRoutes = require('./routes/authRoutes');
const aiRoutes = require('./routes/aiRoutes');
const manualPlanRoutes = require('./routes/manualPlanRoutes');
const logRoutes = require('./routes/logRoutes');
const app = express();

app.use(cors());
app.use(express.json());

// Health Check
app.get('/api/health', async (req, res) => {
  try {
    await prisma.$queryRaw`SELECT 1`;
    res.json({ status: 'success', message: 'Backend is running and connected via Prisma!' });
  } catch (err) {
    res.status(500).json({ error: 'Database connection failed' });
  }
});

// Use Auth Routes (This prefixes everything with /api)
app.use('/api', authRoutes); 

app.use('/api/ai', aiRoutes);

// Use Manual Plan Routes (This prefixes everything with /api)
app.use('/api/manual', manualPlanRoutes);

app.use('/api/logs', logRoutes);

module.exports = app;