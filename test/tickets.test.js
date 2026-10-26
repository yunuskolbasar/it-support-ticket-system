const test = require('node:test');
const assert = require('node:assert/strict');
const { setup, login, userId, ticketOf } = require('./helpers');

const NEW_TICKET = { title: 'Docking station not detected', description: 'The docking station does not show my external screens since this morning.', category: '1', priority: 'Medium' };

test('FT-10 a requester creates a ticket that starts Open and unassigned', async () => {
  const { app, db } = setup();
  const { agent, csrf } = await login(app, 'user1@example.test');
  const res = await agent.post('/tickets').type('form').send({ _csrf: csrf, ...NEW_TICKET }).expect(302);
  const id = Number(res.headers.location.match(/\/tickets\/(\d+)/)[1]);
  const row = db.prepare('SELECT * FROM tickets WHERE id = ?').get(id);
  assert.equal(row.status, 'Open');
  assert.equal(row.assignee_id, null);
  assert.equal(row.requester_id, userId(db, 'user1@example.test'));
  const page = await agent.get(res.headers.location).expect(200);
  assert.match(page.text, /Ticket created/);
  assert.match(page.text, /Docking station not detected/);
});

test('FT-11 invalid ticket input is rejected with field messages', async () => {
  const { app, db } = setup();
  const { agent, csrf } = await login(app, 'user1@example.test');
  const before = db.prepare('SELECT COUNT(*) AS n FROM tickets').get().n;
  const res = await agent.post('/tickets').type('form').send({ _csrf: csrf, title: 'Hi', description: 'short', category: '999', priority: 'Urgent' });
  assert.equal(res.status, 400);
  assert.match(res.text, /Enter a title between 5 and 150 characters/);
  assert.match(res.text, /Describe the problem in 10 to 5000 characters/);
  assert.match(res.text, /Choose a category/);
  assert.match(res.text, /Choose a priority/);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM tickets').get().n, before);
});

test('FT-12 ticket text is escaped when shown', async () => {
  const { app } = setup();
  const { agent, csrf } = await login(app, 'user1@example.test');
  const res = await agent.post('/tickets').type('form')
    .send({ _csrf: csrf, ...NEW_TICKET, title: '<script>alert(1)</script>' }).expect(302);
  const page = await agent.get(res.headers.location);
  assert.ok(!page.text.includes('<script>alert(1)</script>'));
  assert.ok(page.text.includes('&lt;script&gt;alert(1)&lt;/script&gt;'));
});

test('FT-13 a requester comments on their own ticket without counting as the SLA response', async () => {
  const { app, db } = setup();
  const ticket = db.prepare("SELECT * FROM tickets WHERE status = 'Open' AND first_response_at IS NULL AND requester_id = ?").get(userId(db, 'user1@example.test'));
  const { agent, csrf } = await login(app, 'user1@example.test');
  await agent.post(`/tickets/${ticket.id}/comments`).type('form').send({ _csrf: csrf, body: 'Any update on this?' }).expect(302);
  const page = await agent.get(`/tickets/${ticket.id}`);
  assert.match(page.text, /Any update on this\?/);
  assert.equal(db.prepare('SELECT first_response_at FROM tickets WHERE id = ?').get(ticket.id).first_response_at, null);
});

test('FT-14 the first staff comment records the SLA response time', async () => {
  const { app, db } = setup();
  const ticket = db.prepare("SELECT * FROM tickets WHERE first_response_at IS NULL LIMIT 1").get();
  const { agent, csrf } = await login(app, 'agent1@example.test');
  await agent.post(`/tickets/${ticket.id}/comments`).type('form').send({ _csrf: csrf, body: 'Looking into this now.' }).expect(302);
  assert.ok(db.prepare('SELECT first_response_at FROM tickets WHERE id = ?').get(ticket.id).first_response_at);
});

test('FT-15 an empty comment is rejected', async () => {
  const { app, db } = setup();
  const ticket = ticketOf(db, 'user1@example.test');
  const { agent, csrf } = await login(app, 'user1@example.test');
  const res = await agent.post(`/tickets/${ticket.id}/comments`).type('form').send({ _csrf: csrf, body: '   ' });
  assert.equal(res.status, 400);
  assert.match(res.text, /Write a comment/);
});

test('FT-16 staff assign, prioritise and recategorise a ticket and each change is logged', async () => {
  const { app, db } = setup();
  const ticket = db.prepare("SELECT * FROM tickets WHERE assignee_id IS NULL AND status = 'Open' LIMIT 1").get();
  const agentId = userId(db, 'agent2@example.test');
  const newCategory = ticket.category_id === 1 ? 2 : 1;
  const newPriority = ticket.priority === 'Critical' ? 'Low' : 'Critical';
  const { agent, csrf } = await login(app, 'agent1@example.test');
  await agent.post(`/tickets/${ticket.id}/update`).type('form')
    .send({ _csrf: csrf, status: 'In Progress', priority: newPriority, category: String(newCategory), assignee: String(agentId) }).expect(302);
  const row = db.prepare('SELECT * FROM tickets WHERE id = ?').get(ticket.id);
  assert.equal(row.status, 'In Progress');
  assert.equal(row.priority, newPriority);
  assert.equal(row.category_id, newCategory);
  assert.equal(row.assignee_id, agentId);
  assert.ok(row.first_response_at, 'leaving Open counts as a response');
  const fields = db.prepare('SELECT field FROM ticket_events WHERE ticket_id = ? ORDER BY id').all(ticket.id).map((e) => e.field);
  assert.deepEqual(fields.sort(), ['assignee', 'category', 'priority', 'status']);
  const page = await agent.get(`/tickets/${ticket.id}`);
  assert.match(page.text, /changed status/);
});

test('FT-17 resolving sets the resolution time and reopening clears it', async () => {
  const { app, db } = setup();
  const ticket = db.prepare("SELECT * FROM tickets WHERE status = 'In Progress' LIMIT 1").get();
  const { agent, csrf } = await login(app, 'agent1@example.test');
  const send = (status) => agent.post(`/tickets/${ticket.id}/update`).type('form')
    .send({ _csrf: csrf, status, priority: ticket.priority, category: String(ticket.category_id), assignee: String(ticket.assignee_id ?? '') }).expect(302);
  await send('Resolved');
  assert.ok(db.prepare('SELECT resolved_at FROM tickets WHERE id = ?').get(ticket.id).resolved_at);
  await send('In Progress');
  assert.equal(db.prepare('SELECT resolved_at FROM tickets WHERE id = ?').get(ticket.id).resolved_at, null);
});

test('FT-18 a ticket can only be assigned to support staff', async () => {
  const { app, db } = setup();
  const ticket = db.prepare("SELECT * FROM tickets WHERE assignee_id IS NULL LIMIT 1").get();
  const { agent, csrf } = await login(app, 'agent1@example.test');
  const res = await agent.post(`/tickets/${ticket.id}/update`).type('form')
    .send({ _csrf: csrf, status: 'Open', priority: ticket.priority, category: String(ticket.category_id), assignee: String(userId(db, 'user2@example.test')) });
  assert.equal(res.status, 400);
  assert.equal(db.prepare('SELECT assignee_id FROM tickets WHERE id = ?').get(ticket.id).assignee_id, null);
});

test('FT-20 staff changing the status of a ticket they raised themselves is not an SLA response', async () => {
  const { app, db } = setup();
  const { agent, csrf } = await login(app, 'agent1@example.test');
  const created = await agent.post('/tickets').type('form').send({ _csrf: csrf, ...NEW_TICKET }).expect(302);
  const id = Number(created.headers.location.match(/\/tickets\/(\d+)/)[1]);
  await agent.post(`/tickets/${id}/update`).type('form')
    .send({ _csrf: csrf, status: 'In Progress', priority: NEW_TICKET.priority, category: NEW_TICKET.category, assignee: '' }).expect(302);
  assert.equal(db.prepare('SELECT first_response_at FROM tickets WHERE id = ?').get(id).first_response_at, null);
});

test('FT-21 an oversized form is refused with 413, not a server error', async () => {
  const { app } = setup();
  const { agent, csrf } = await login(app, 'user1@example.test');
  const res = await agent.post('/tickets').type('form').send({ _csrf: csrf, ...NEW_TICKET, title: 'x'.repeat(110000) });
  assert.equal(res.status, 413);
  assert.match(res.text, /too large/);
});

test('FT-19 a closed ticket accepts no new comments', async () => {
  const { app, db } = setup();
  const ticket = db.prepare("SELECT * FROM tickets WHERE status = 'Closed' LIMIT 1").get();
  const owner = db.prepare('SELECT email FROM users WHERE id = ?').get(ticket.requester_id).email;
  const { agent, csrf } = await login(app, owner);
  const res = await agent.post(`/tickets/${ticket.id}/comments`).type('form').send({ _csrf: csrf, body: 'It broke again.' });
  assert.equal(res.status, 400);
  assert.match(res.text, /This ticket is closed/);
});
