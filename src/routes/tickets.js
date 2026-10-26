const express = require('express');
const { requireLogin, requireRole, isStaff, STAFF_ROLES } = require('../auth');
const { STATUSES, PRIORITIES } = require('../db');
const { getTicket, listTickets, ticketTimeline, createTicket, addComment, updateTicket } = require('../tickets');

const FILTER_KEYS = ['q', 'status', 'priority', 'category', 'assignee', 'sla'];

module.exports = (db) => {
  const router = express.Router();
  const categories = () => db.prepare('SELECT id, name FROM categories ORDER BY name').all();
  const staffUsers = () => db.prepare(`SELECT id, name FROM users WHERE role IN (${STAFF_ROLES.map(() => '?').join(',')}) ORDER BY name`).all(...STAFF_ROLES);

  // Returns the ticket only if this user may see it; others get the same 404 as a missing ticket.
  function loadVisibleTicket(req, res, next) {
    const ticket = getTicket(db, Number(req.params.id));
    if (!ticket || (!isStaff(req.user) && ticket.requester_id !== req.user.id)) {
      return res.status(404).render('error', { title: 'Ticket not found', message: 'This ticket does not exist, or you do not have access to it.' });
    }
    req.ticket = ticket;
    next();
  }

  function renderTicket(res, ticket, { status = 200, commentError = null, commentBody = '', updateError = null } = {}) {
    res.status(status).render('ticket', {
      title: `${res.locals.ref(ticket.id)} ${ticket.title}`,
      ticket,
      timeline: ticketTimeline(db, ticket.id),
      categories: categories(),
      staffUsers: staffUsers(),
      statuses: STATUSES,
      priorities: PRIORITIES,
      commentError,
      commentBody,
      updateError,
    });
  }

  router.get('/tickets', requireLogin, (req, res) => {
    const filters = {};
    for (const key of FILTER_KEYS) {
      const value = String(req.query[key] || '').trim();
      if (value) filters[key] = value.slice(0, 100);
    }
    const tickets = listTickets(db, { user: req.user, staff: res.locals.staff, filters });
    res.render('tickets', {
      title: res.locals.staff ? 'Ticket queue' : 'My tickets',
      tickets,
      filters,
      filtered: Object.keys(filters).length > 0,
      categories: categories(),
      staffUsers: staffUsers(),
      statuses: STATUSES,
      priorities: PRIORITIES,
    });
  });

  router.get('/tickets/new', requireLogin, (req, res) => {
    res.render('ticket-new', { title: 'New ticket', categories: categories(), priorities: PRIORITIES, errors: {}, values: { priority: 'Medium' } });
  });

  router.post('/tickets', requireLogin, (req, res) => {
    const values = {
      title: String(req.body.title || '').trim(),
      description: String(req.body.description || '').trim(),
      category: String(req.body.category || ''),
      priority: String(req.body.priority || ''),
    };
    const errors = {};
    if (values.title.length < 5 || values.title.length > 150) errors.title = 'Enter a title between 5 and 150 characters.';
    if (values.description.length < 10 || values.description.length > 5000) errors.description = 'Describe the problem in 10 to 5000 characters.';
    const category = db.prepare('SELECT id FROM categories WHERE id = ?').get(Number(values.category));
    if (!category) errors.category = 'Choose a category.';
    if (!PRIORITIES.includes(values.priority)) errors.priority = 'Choose a priority.';

    if (Object.keys(errors).length) {
      return res.status(400).render('ticket-new', { title: 'New ticket', currentPath: '/tickets/new', categories: categories(), priorities: PRIORITIES, errors, values });
    }
    const id = createTicket(db, {
      title: values.title, description: values.description, categoryId: category.id, priority: values.priority, requesterId: req.user.id,
    });
    res.redirect(`/tickets/${id}?created=1`);
  });

  router.get('/tickets/:id', requireLogin, loadVisibleTicket, (req, res) => {
    res.locals.notice = { created: 'Ticket created. The service desk will reply here.', commented: 'Comment added.', updated: 'Ticket updated.' }[Object.keys(req.query)[0]] || null;
    renderTicket(res, req.ticket);
  });

  router.post('/tickets/:id/comments', requireLogin, loadVisibleTicket, (req, res) => {
    const body = String(req.body.body || '').trim();
    if (body.length < 1 || body.length > 5000) {
      return renderTicket(res, req.ticket, { status: 400, commentError: 'Write a comment of up to 5000 characters.', commentBody: body });
    }
    if (req.ticket.status === 'Closed') {
      return renderTicket(res, req.ticket, { status: 400, commentError: 'This ticket is closed. Open a new ticket if the problem is back.', commentBody: body });
    }
    // A staff member commenting on a ticket they raised themselves is not a service desk response.
    const response = res.locals.staff && req.ticket.requester_id !== req.user.id;
    addComment(db, { ticket: req.ticket, author: req.user, staff: response, body });
    res.redirect(`/tickets/${req.ticket.id}?commented=1#timeline`);
  });

  router.post('/tickets/:id/update', requireRole(...STAFF_ROLES), loadVisibleTicket, (req, res) => {
    const ticket = req.ticket;
    const status = String(req.body.status || '');
    const priority = String(req.body.priority || '');
    const category = db.prepare('SELECT id, name FROM categories WHERE id = ?').get(Number(req.body.category));
    const assigneeRaw = String(req.body.assignee || '');
    const assignee = assigneeRaw ? staffUsers().find((u) => u.id === Number(assigneeRaw)) : null;

    if (!STATUSES.includes(status) || !PRIORITIES.includes(priority) || !category || (assigneeRaw && !assignee)) {
      return renderTicket(res, ticket, { status: 400, updateError: 'One of the selected values is not valid. Reload the page and try again.' });
    }

    const changed = updateTicket(db, {
      ticket,
      actor: req.user,
      changes: { status, priority, category_id: category.id, assignee_id: assignee ? assignee.id : null },
      names: {
        old: { status: ticket.status, priority: ticket.priority, category_id: ticket.category_name, assignee_id: ticket.assignee_name },
        new: { status, priority, category_id: category.name, assignee_id: assignee ? assignee.name : null },
      },
    });
    res.redirect(`/tickets/${ticket.id}${changed ? '?updated=1' : ''}`);
  });

  return router;
};
