const express = require('express');
const { requireLogin } = require('../auth');
const { listTickets } = require('../tickets');
const { STATUSES, PRIORITIES } = require('../db');

module.exports = (db) => {
  const router = express.Router();

  router.get('/dashboard', requireLogin, (req, res) => {
    const staff = res.locals.staff;
    const all = listTickets(db, { user: req.user, staff });
    const active = all.filter((t) => t.status !== 'Resolved' && t.status !== 'Closed');

    const byStatus = STATUSES.map((s) => ({ name: s, count: all.filter((t) => t.status === s).length }));
    const byPriority = PRIORITIES.slice().reverse().map((p) => ({ name: p, count: active.filter((t) => t.priority === p).length }));
    const categories = db.prepare('SELECT id, name FROM categories ORDER BY name').all();
    const byCategory = categories.map((c) => ({ id: c.id, name: c.name, count: active.filter((t) => t.category_id === c.id).length }));

    // Breached first, then whichever target falls due soonest.
    const nextDue = (t) => Math.min(...['response', 'resolution']
      .filter((k) => t.sla[k].state !== 'met')
      .map((k) => Date.parse(t.sla[k].dueAt)));
    const attention = active
      .filter((t) => t.slaWorst === 'breached' || t.slaWorst === 'at_risk')
      .sort((a, b) => (a.slaWorst === b.slaWorst ? nextDue(a) - nextDue(b) : a.slaWorst === 'breached' ? -1 : 1));

    res.render('dashboard', {
      title: 'Dashboard',
      total: all.length,
      activeCount: active.length,
      byStatus,
      byPriority,
      byCategory,
      attention,
      unassigned: staff ? active.filter((t) => !t.assignee_id).length : 0,
      mine: staff ? active.filter((t) => t.assignee_id === req.user.id).length : 0,
      breached: active.filter((t) => t.slaWorst === 'breached').length,
      atRisk: active.filter((t) => t.slaWorst === 'at_risk').length,
    });
  });

  return router;
};
