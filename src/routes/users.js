const express = require('express');
const bcrypt = require('bcryptjs');
const { requireRole } = require('../auth');
const { ROLES } = require('../db');

const ROLE_NAMES = { user: 'Requester', agent: 'Support agent', admin: 'Administrator' };

module.exports = (db) => {
  const router = express.Router();
  const listUsers = () => db.prepare('SELECT id, name, email, role, created_at FROM users ORDER BY role, name').all();

  function render(res, { status = 200, errors = {}, values = { role: 'user' }, notice = null } = {}) {
    res.status(status).render('users', { title: 'Users', currentPath: '/users', users: listUsers(), roles: ROLES, roleNames: ROLE_NAMES, errors, values, notice });
  }

  router.get('/users', requireRole('admin'), (req, res) => {
    render(res, { notice: req.query.created ? 'User account created.' : req.query.role ? 'Role updated.' : null });
  });

  router.post('/users', requireRole('admin'), (req, res) => {
    const values = {
      name: String(req.body.name || '').trim(),
      email: String(req.body.email || '').trim(),
      role: String(req.body.role || ''),
    };
    const password = String(req.body.password || '');
    const errors = {};
    if (values.name.length < 2 || values.name.length > 100) errors.name = 'Enter a name between 2 and 100 characters.';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(values.email) || values.email.length > 254) errors.email = 'Enter a valid email address.';
    else if (db.prepare('SELECT 1 FROM users WHERE email = ?').get(values.email)) errors.email = 'An account with this email already exists.';
    if (!ROLES.includes(values.role)) errors.role = 'Choose a role.';
    if (password.length < 12 || password.length > 128) errors.password = 'Use a password of 12 to 128 characters.';

    if (Object.keys(errors).length) return render(res, { status: 400, errors, values });

    db.prepare('INSERT INTO users (name, email, password_hash, role, created_at) VALUES (?, ?, ?, ?, ?)')
      .run(values.name, values.email, bcrypt.hashSync(password, 10), values.role, new Date().toISOString());
    res.redirect('/users?created=1');
  });

  router.post('/users/:id/role', requireRole('admin'), (req, res) => {
    const target = db.prepare('SELECT id FROM users WHERE id = ?').get(Number(req.params.id));
    const role = String(req.body.role || '');
    if (!target || !ROLES.includes(role)) {
      return render(res, { status: 400, errors: { list: 'That user or role does not exist.' } });
    }
    // Keeps at least one administrator able to manage accounts.
    if (target.id === req.user.id && role !== 'admin') {
      return render(res, { status: 400, errors: { list: 'You cannot remove your own administrator role.' } });
    }
    db.prepare('UPDATE users SET role = ? WHERE id = ?').run(role, target.id);
    res.redirect('/users?role=1');
  });

  return router;
};
