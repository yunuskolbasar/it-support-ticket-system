const express = require('express');
const bcrypt = require('bcryptjs');

module.exports = (db) => {
  const router = express.Router();

  router.get('/', (req, res) => res.redirect(req.user ? '/dashboard' : '/login'));

  router.get('/login', (req, res) => {
    if (req.user) return res.redirect('/dashboard');
    res.render('login', { title: 'Sign in', error: null, email: '' });
  });

  router.post('/login', (req, res, next) => {
    const email = String(req.body.email || '').trim();
    const password = String(req.body.password || '');
    const user = db.prepare('SELECT id, password_hash FROM users WHERE email = ?').get(email);
    // Same message for unknown email and wrong password, so accounts cannot be enumerated.
    if (!user || !bcrypt.compareSync(password, user.password_hash)) {
      return res.status(401).render('login', { title: 'Sign in', error: 'Email or password is incorrect.', email });
    }
    req.session.regenerate((err) => {
      if (err) return next(err);
      req.session.userId = user.id;
      res.redirect('/dashboard');
    });
  });

  router.post('/logout', (req, res, next) => {
    req.session.destroy((err) => {
      if (err) return next(err);
      res.clearCookie('sid');
      res.redirect('/login');
    });
  });

  return router;
};
