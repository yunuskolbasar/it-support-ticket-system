const crypto = require('node:crypto');

const STAFF_ROLES = ['agent', 'admin'];

function isStaff(user) {
  return Boolean(user) && STAFF_ROLES.includes(user.role);
}

function requireLogin(req, res, next) {
  if (!req.user) return res.redirect('/login');
  next();
}

function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.user) return res.redirect('/login');
    if (!roles.includes(req.user.role)) {
      return res.status(403).render('error', {
        title: 'No access',
        message: 'Your account does not have permission to open this page.',
      });
    }
    next();
  };
}

// Synchronizer token pattern: one random token per session, checked on every POST.
function csrf(req, res, next) {
  if (!req.session.csrfToken) req.session.csrfToken = crypto.randomBytes(32).toString('hex');
  res.locals.csrfToken = req.session.csrfToken;
  if (req.method === 'POST') {
    const sent = Buffer.from(String(req.body?._csrf || ''));
    const expected = Buffer.from(req.session.csrfToken);
    if (sent.length !== expected.length || !crypto.timingSafeEqual(sent, expected)) {
      return res.status(403).render('error', {
        title: 'Form expired',
        message: 'The form could not be checked. Go back, reload the page and submit it again.',
      });
    }
  }
  next();
}

module.exports = { isStaff, requireLogin, requireRole, csrf, STAFF_ROLES };
