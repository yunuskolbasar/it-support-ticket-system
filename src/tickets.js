const { evaluateSla, worstState } = require('./sla');

const TICKET_SELECT = `
SELECT t.*, c.name AS category_name,
       r.name AS requester_name, a.name AS assignee_name,
       p.response_hours, p.resolution_hours
FROM tickets t
JOIN categories c ON c.id = t.category_id
JOIN users r ON r.id = t.requester_id
LEFT JOIN users a ON a.id = t.assignee_id
JOIN sla_policies p ON p.priority = t.priority
`;

function withSla(row, now) {
  if (!row) return row;
  const sla = evaluateSla(row, row, now);
  return { ...row, sla, slaWorst: worstState(sla) };
}

function getTicket(db, id, now = Date.now()) {
  return withSla(db.prepare(`${TICKET_SELECT} WHERE t.id = ?`).get(id), now);
}

// Requesters only ever see their own tickets; staff see everything.
function listTickets(db, { user, staff, filters = {}, now = Date.now() }) {
  const where = [];
  const params = [];
  if (!staff) {
    where.push('t.requester_id = ?');
    params.push(user.id);
  }
  if (filters.status === 'active') where.push("t.status NOT IN ('Resolved', 'Closed')");
  else if (filters.status) { where.push('t.status = ?'); params.push(filters.status); }
  if (filters.priority) { where.push('t.priority = ?'); params.push(filters.priority); }
  if (filters.category) { where.push('t.category_id = ?'); params.push(Number(filters.category)); }
  if (staff && filters.assignee === 'none') where.push('t.assignee_id IS NULL');
  else if (staff && filters.assignee === 'me') { where.push('t.assignee_id = ?'); params.push(user.id); }
  else if (staff && filters.assignee) { where.push('t.assignee_id = ?'); params.push(Number(filters.assignee)); }
  if (filters.q) {
    where.push("(t.title LIKE ? ESCAPE '\\' OR t.description LIKE ? ESCAPE '\\')");
    const like = `%${filters.q.replace(/[\\%_]/g, (m) => '\\' + m)}%`;
    params.push(like, like);
  }
  const sql = `${TICKET_SELECT} ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ORDER BY t.created_at DESC`;
  let rows = db.prepare(sql).all(...params).map((r) => withSla(r, now));
  if (filters.sla) rows = rows.filter((r) => r.slaWorst === filters.sla);
  return rows;
}

function ticketTimeline(db, ticketId) {
  const comments = db.prepare(`
    SELECT 'comment' AS kind, cm.body, cm.created_at, u.name AS actor_name, u.role AS actor_role
    FROM comments cm JOIN users u ON u.id = cm.author_id WHERE cm.ticket_id = ?`).all(ticketId);
  const events = db.prepare(`
    SELECT 'event' AS kind, e.field, e.old_value, e.new_value, e.created_at, u.name AS actor_name, u.role AS actor_role
    FROM ticket_events e JOIN users u ON u.id = e.actor_id WHERE e.ticket_id = ?`).all(ticketId);
  return [...comments, ...events].sort((a, b) => a.created_at.localeCompare(b.created_at));
}

function createTicket(db, { title, description, categoryId, priority, requesterId, now = new Date() }) {
  const ts = now.toISOString();
  return db.prepare(`INSERT INTO tickets
    (title, description, category_id, priority, status, requester_id, created_at, updated_at)
    VALUES (?, ?, ?, ?, 'Open', ?, ?, ?)`).run(title, description, categoryId, priority, requesterId, ts, ts).lastInsertRowid;
}

function addComment(db, { ticket, author, staff, body, now = new Date() }) {
  const ts = now.toISOString();
  db.prepare('INSERT INTO comments (ticket_id, author_id, body, created_at) VALUES (?, ?, ?, ?)').run(ticket.id, author.id, body, ts);
  // The first staff reply counts as the SLA response.
  if (staff && !ticket.first_response_at) {
    db.prepare('UPDATE tickets SET first_response_at = ? WHERE id = ?').run(ts, ticket.id);
  }
  db.prepare('UPDATE tickets SET updated_at = ? WHERE id = ?').run(ts, ticket.id);
}

function updateTicket(db, { ticket, actor, changes, names, now = new Date() }) {
  const ts = now.toISOString();
  const log = db.prepare('INSERT INTO ticket_events (ticket_id, actor_id, field, old_value, new_value, created_at) VALUES (?, ?, ?, ?, ?, ?)');
  const sets = [];
  const params = [];

  for (const [field, value] of Object.entries(changes)) {
    if (value === ticket[field]) continue;
    sets.push(`${field} = ?`);
    params.push(value);
    const label = { status: 'status', priority: 'priority', category_id: 'category', assignee_id: 'assignee' }[field];
    log.run(ticket.id, actor.id, label, names.old[field] ?? null, names.new[field] ?? null, ts);
  }
  if (!sets.length) return false;

  const status = changes.status ?? ticket.status;
  // As with comments, staff acting on a ticket they raised themselves is not a response.
  const isResponse = actor.id !== ticket.requester_id;
  if (isResponse && status !== 'Open' && !ticket.first_response_at) { sets.push('first_response_at = ?'); params.push(ts); }
  const done = status === 'Resolved' || status === 'Closed';
  // Reopening a ticket clears the resolution time so the resolution SLA runs again.
  if (done && !ticket.resolved_at) { sets.push('resolved_at = ?'); params.push(ts); }
  if (!done && ticket.resolved_at) sets.push('resolved_at = NULL');

  sets.push('updated_at = ?');
  params.push(ts, ticket.id);
  db.prepare(`UPDATE tickets SET ${sets.join(', ')} WHERE id = ?`).run(...params);
  return true;
}

module.exports = { getTicket, listTickets, ticketTimeline, createTicket, addComment, updateTicket };
