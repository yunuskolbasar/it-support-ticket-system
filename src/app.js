const path = require('node:path');
const crypto = require('node:crypto');
const express = require('express');
const session = require('express-session');
const { csrf, isStaff } = require('./auth');
const { LABELS: SLA_LABELS } = require('./sla');

const dateFormat = new Intl.DateTimeFormat('en-GB', {
  day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit',
  timeZone: process.env.TZ || 'Europe/London',
});

function createApp({ db, sessionSecret = process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex') }) {
  const app = express();
  app.set('view engine', 'ejs');
  app.set('views', path.join(__dirname, '..', 'views'));
  app.disable('x-powered-by');
  // In production HTTPS ends at a reverse proxy; trust its X-Forwarded-Proto so the Secure cookie is sent.
  if (process.env.NODE_ENV === 'production') app.set('trust proxy', 1);

  app.use(express.static(path.join(__dirname, '..', 'public')));
  app.use(express.urlencoded({ extended: false, limit: '100kb' }));
  app.use(session({
    name: 'sid',
    secret: sessionSecret,
    resave: false,
    saveUninitialized: false,
    cookie: { httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production', maxAge: 8 * 60 * 60 * 1000 },
  }));

  // Reload the user on every request so role changes and removals apply at once.
  app.use((req, res, next) => {
    req.user = req.session.userId
      ? db.prepare('SELECT id, name, email, role FROM users WHERE id = ?').get(req.session.userId)
      : null;
    res.locals.user = req.user;
    res.locals.staff = isStaff(req.user);
    res.locals.currentPath = req.path;
    res.locals.formatDate = (iso) => (iso ? dateFormat.format(new Date(iso)) : '');
    res.locals.ref = (id) => `T-${String(id).padStart(4, '0')}`;
    res.locals.slaLabels = SLA_LABELS;
    next();
  });
  app.use(csrf);

  app.use(require('./routes/auth')(db));
  app.use(require('./routes/dashboard')(db));
  app.use(require('./routes/tickets')(db));
  app.use(require('./routes/users')(db));

  app.use((req, res) => {
    res.status(404).render('error', { title: 'Page not found', message: 'The page or ticket you asked for does not exist, or you do not have access to it.' });
  });

  app.use((err, req, res, next) => {
    // The error may come from middleware that ran before the view locals were set.
    res.locals.user ??= null;
    res.locals.staff ??= false;
    res.locals.csrfToken ??= '';
    // Body parser errors (oversized or malformed forms) carry their own 4xx status.
    const status = err.status || err.statusCode;
    if (status >= 400 && status < 500) {
      return res.status(status).render('error', { title: 'Request not accepted', message: status === 413 ? 'The form was too large to send. Shorten the text and try again.' : 'The request could not be read. Go back and try again.' });
    }
    console.error(err);
    res.status(500).render('error', { title: 'Something went wrong', message: 'The server could not finish this request. Try again, and contact the service desk if it keeps happening.' });
  });

  return app;
}

module.exports = { createApp };
