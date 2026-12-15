const jwt = require('jsonwebtoken');
const path = require('path');
const env = require('../config/env');
const User = require('../models/User');
const AppError = require('../utils/AppError');

const ROLE_PORTALS = {
  ADMIN: '/admin',
  MANAGER: '/manager',
  CUSTOMER: '/customer',
  DRIVER: '/driver'
};

function extractToken(req) {
  if (req.cookies && req.cookies[env.cookieName]) {
    return req.cookies[env.cookieName];
  }
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    return authHeader.slice(7).trim();
  }
  return null;
}

async function authenticate(req, res, next) {
  try {
    const token = extractToken(req);
    if (!token) {
      return next(new AppError('Authentication required. Please log in.', 401));
    }

    const decoded = jwt.verify(token, env.jwtSecret);
    const user = await User.findById(decoded.id);
    if (!user) {
      return next(new AppError('User account no longer exists.', 401));
    }
    if (!user.isActive) {
      return next(new AppError('Your account has been deactivated. Contact an administrator.', 403));
    }

    req.user = user;
    next();
  } catch (err) {
    if (err.name === 'TokenExpiredError') {
      return next(new AppError('Session expired. Please log in again.', 401));
    }
    if (err.name === 'JsonWebTokenError') {
      return next(new AppError('Invalid authentication token.', 401));
    }
    next(err);
  }
}

function authorize(...allowedRoles) {
  return (req, res, next) => {
    if (!req.user) {
      return next(new AppError('Authentication required.', 401));
    }
    if (!allowedRoles.includes(req.user.role)) {
      return next(new AppError('Access denied. You do not have permission for this resource.', 403));
    }
    next();
  };
}

function requirePortalAccess(expectedRole) {
  return async (req, res, next) => {
    try {
      const token = extractToken(req);
      if (!token) {
        return res.redirect('/login?reason=auth');
      }

      const decoded = jwt.verify(token, env.jwtSecret);
      const user = await User.findById(decoded.id);
      if (!user || !user.isActive) {
        res.clearCookie(env.cookieName, { path: '/' });
        return res.redirect('/login?reason=auth');
      }

      if (user.role !== expectedRole) {
        const ownPortal = ROLE_PORTALS[user.role] || '/login';
        return res.status(403).send(`<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>403 Access Denied | CarEase</title>
  <style>
    body { margin:0; font-family: 'Plus Jakarta Sans', system-ui, sans-serif; background:#0b0f19; color:#f8fafc; min-height:100vh; display:flex; align-items:center; justify-content:center; padding:24px; }
    .box { max-width:460px; width:100%; background:#111827; border:1px solid rgba(255,255,255,0.1); border-radius:18px; padding:32px; text-align:center; box-shadow:0 20px 50px rgba(0,0,0,0.6); }
    h1 { color:#ef4444; font-size:1.5rem; margin-bottom:10px; }
    p { color:#94a3b8; font-size:0.95rem; line-height:1.6; margin-bottom:24px; }
    .actions { display:flex; gap:12px; justify-content:center; flex-wrap:wrap; }
    a { text-decoration:none; padding:10px 18px; border-radius:10px; font-weight:600; font-size:0.9rem; }
    .primary { background:linear-gradient(135deg,#6366f1,#4f46e5); color:#fff; }
    .secondary { background:rgba(255,255,255,0.08); color:#f8fafc; border:1px solid rgba(255,255,255,0.12); }
  </style>
</head>
<body>
  <div class="box">
    <h1>403 — Unauthorized Portal Access</h1>
    <p>You are signed in as <strong>${user.role}</strong> and cannot access the <strong>${expectedRole}</strong> portal.</p>
    <div class="actions">
      <a class="primary" href="${ownPortal}">Go to My Portal</a>
      <a class="secondary" href="/login">Switch Account</a>
    </div>
  </div>
</body>
</html>`);
      }

      req.user = user;
      next();
    } catch {
      res.clearCookie(env.cookieName, { path: '/' });
      return res.redirect('/login?reason=expired');
    }
  };
}

module.exports = {
  ROLE_PORTALS,
  authenticate,
  authorize,
  requirePortalAccess,
  extractToken
};
