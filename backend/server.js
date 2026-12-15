const path = require('path');
const express = require('express');
const cookieParser = require('cookie-parser');
const cors = require('cors');
const env = require('./config/env');
const { connectDB } = require('./config/db');
const { requirePortalAccess } = require('./middleware/authMiddleware');
const { notFound, errorHandler } = require('./middleware/errorMiddleware');

const authRoutes = require('./routes/authRoutes');
const adminRoutes = require('./routes/adminRoutes');
const managerRoutes = require('./routes/managerRoutes');
const carRoutes = require('./routes/carRoutes');
const reservationRoutes = require('./routes/reservationRoutes');
const assignmentRoutes = require('./routes/assignmentRoutes');
const driverRoutes = require('./routes/driverRoutes');
const driverPortalRoutes = require('./routes/driverPortalRoutes');
const customerRoutes = require('./routes/customerRoutes');
const paymentRoutes = require('./routes/paymentRoutes');
const feedbackRoutes = require('./routes/feedbackRoutes');
const reportRoutes = require('./routes/reportRoutes');
const notificationRoutes = require('./routes/notificationRoutes');

const app = express();
const FRONTEND_DIR = path.resolve(__dirname, '../frontend');

// Core middleware
app.use(
  cors({
    origin: true,
    credentials: true
  })
);
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true }));
app.use(cookieParser());

// Health check
app.get('/api/health', (_req, res) => {
  res.json({ success: true, service: 'CarEase API', status: 'healthy', timestamp: new Date().toISOString() });
});

// API Routes
app.use('/api/auth', authRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/manager', managerRoutes);
app.use('/api/cars', carRoutes);
app.use('/api/reservations', reservationRoutes);
app.use('/api/assignments', assignmentRoutes);
app.use('/api/drivers', driverRoutes);
app.use('/api/driver', driverPortalRoutes);
app.use('/api/customers', customerRoutes);
app.use('/api/payments', paymentRoutes);
app.use('/api/feedback', feedbackRoutes);
app.use('/api/reports', reportRoutes);
app.use('/api/notifications', notificationRoutes);

// Protected Portal HTML Entrypoints (strictly gated by JWT + role)
app.get(['/admin', '/admin/', '/admin/index.html'], requirePortalAccess('ADMIN'), (_req, res) => {
  res.sendFile(path.join(FRONTEND_DIR, 'admin', 'index.html'));
});

app.get(['/manager', '/manager/', '/manager/index.html'], requirePortalAccess('MANAGER'), (_req, res) => {
  res.sendFile(path.join(FRONTEND_DIR, 'manager', 'index.html'));
});

app.get(['/customer', '/customer/', '/customer/index.html'], requirePortalAccess('CUSTOMER'), (_req, res) => {
  res.sendFile(path.join(FRONTEND_DIR, 'customer', 'index.html'));
});

app.get(['/driver', '/driver/', '/driver/index.html'], requirePortalAccess('DRIVER'), (_req, res) => {
  res.sendFile(path.join(FRONTEND_DIR, 'driver', 'index.html'));
});

// Unified Login Page
app.get(['/', '/login', '/login.html'], (_req, res) => {
  res.sendFile(path.join(FRONTEND_DIR, 'login.html'));
});

// Serve static assets (CSS, JS, images) while preventing bypass of gated HTML pages
app.use(
  express.static(FRONTEND_DIR, {
    index: false
  })
);

// 404 & Centralized Error Handler
app.use('/api', notFound);
app.use((req, res) => {
  res.status(404).redirect('/login');
});
app.use(errorHandler);

async function startServer() {
  await connectDB();
  app.listen(env.port, () => {
    console.log(`CarEase Server running at http://127.0.0.1:${env.port}`);
  });
}

if (require.main === module) {
  startServer().catch((err) => {
    console.error('Failed to start CarEase server:', err);
    process.exit(1);
  });
}

module.exports = { app, startServer };
