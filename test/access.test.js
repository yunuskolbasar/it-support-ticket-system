const test = require('node:test');
const assert = require('node:assert/strict');
const { setup, login, userId, ticketOf } = require('./helpers');

test('AC-01 a requester sees only their own tickets in the list', async () => {
  const { app, db } = setup();
  const { agent } = await login(app, 'user1@example.test');
  const res = await agent.get('/tickets').expect(200);
  const own = db.prepare('SELECT title FROM tickets WHERE requester_id = ?').all(userId(db, 'user1@example.test'));
  const others = db.prepare('SELECT title FROM tickets WHERE requester_id <> ?').all(userId(db, 'user1@example.test'));
  for (const t of own) assert.ok(res.text.includes(t.title), t.title);
  for (const t of others) assert.ok(!res.text.includes(t.title), t.title);
});

test('AC-02 a requester cannot open or comment on another requester\'s ticket', async () => {
  const { app, db } = setup();
  const other = ticketOf(db, 'user2@example.test');
  const { agent, csrf } = await login(app, 'user1@example.test');
  assert.equal((await agent.get(`/tickets/${other.id}`)).status, 404);
  const res = await agent.post(`/tickets/${other.id}/comments`).type('form').send({ _csrf: csrf, body: 'Should not be saved' });
  assert.equal(res.status, 404);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM comments WHERE body = ?').get('Should not be saved').n, 0);
});

test('AC-03 a requester cannot change status, priority or assignment', async () => {
  const { app, db } = setup();
  const own = ticketOf(db, 'user1@example.test');
  const { agent, csrf } = await login(app, 'user1@example.test');
  const res = await agent.post(`/tickets/${own.id}/update`).type('form')
    .send({ _csrf: csrf, status: 'Closed', priority: 'Critical', category: String(own.category_id), assignee: '' });
  assert.equal(res.status, 403);
  const row = db.prepare('SELECT status, priority FROM tickets WHERE id = ?').get(own.id);
  assert.equal(row.status, own.status);
  assert.equal(row.priority, own.priority);
});

test('AC-04 the manage form is shown to staff only', async () => {
  const { app, db } = setup();
  const own = ticketOf(db, 'user1@example.test');
  const requester = await login(app, 'user1@example.test');
  assert.ok(!(await requester.agent.get(`/tickets/${own.id}`)).text.includes('Manage ticket'));
  const staff = await login(app, 'agent1@example.test');
  assert.ok((await staff.agent.get(`/tickets/${own.id}`)).text.includes('Manage ticket'));
});

test('AC-05 support agents see every ticket', async () => {
  const { app, db } = setup();
  const { agent } = await login(app, 'agent2@example.test');
  const res = await agent.get('/tickets').expect(200);
  for (const t of db.prepare('SELECT title FROM tickets').all()) assert.ok(res.text.includes(t.title), t.title);
});

test('AC-06 only administrators can open user management', async () => {
  const { app } = setup();
  for (const email of ['user1@example.test', 'agent1@example.test']) {
    const { agent } = await login(app, email);
    assert.equal((await agent.get('/users')).status, 403, email);
  }
  const { agent } = await login(app, 'admin@example.test');
  assert.equal((await agent.get('/users')).status, 200);
});

test('AC-07 an agent cannot create accounts or change roles', async () => {
  const { app, db } = setup();
  const { agent, csrf } = await login(app, 'agent1@example.test');
  const create = await agent.post('/users').type('form').send({ _csrf: csrf, name: 'Extra Admin', email: 'extra@example.test', role: 'admin', password: 'long-enough-password' });
  assert.equal(create.status, 403);
  const promote = await agent.post(`/users/${userId(db, 'agent1@example.test')}/role`).type('form').send({ _csrf: csrf, role: 'admin' });
  assert.equal(promote.status, 403);
  assert.equal(db.prepare('SELECT role FROM users WHERE email = ?').get('agent1@example.test').role, 'agent');
});

test('AC-08 an administrator creates a user who can then sign in', async () => {
  const { app } = setup();
  const { agent, csrf } = await login(app, 'admin@example.test');
  await agent.post('/users').type('form').send({ _csrf: csrf, name: 'Jo Fielding', email: 'user4@example.test', role: 'user', password: 'a-long-test-password' }).expect(302);
  const signedIn = await login(app, 'user4@example.test', 'a-long-test-password');
  assert.match((await signedIn.agent.get('/dashboard')).text, /Jo Fielding/);
});

test('AC-09 user creation validates input and rejects duplicate emails', async () => {
  const { app } = setup();
  const { agent, csrf } = await login(app, 'admin@example.test');
  const res = await agent.post('/users').type('form').send({ _csrf: csrf, name: 'X', email: 'user1@example.test', role: 'owner', password: 'short' });
  assert.equal(res.status, 400);
  assert.match(res.text, /An account with this email already exists/);
  assert.match(res.text, /Choose a role/);
  assert.match(res.text, /12 to 128 characters/);
});

test('AC-10 a role change applies on the next request', async () => {
  const { app, db } = setup();
  const requester = await login(app, 'user1@example.test');
  assert.equal((await requester.agent.get('/users')).status, 403);
  const admin = await login(app, 'admin@example.test');
  await admin.agent.post(`/users/${userId(db, 'user1@example.test')}/role`).type('form').send({ _csrf: admin.csrf, role: 'agent' }).expect(302);
  const res = await requester.agent.get('/tickets');
  assert.match(res.text, /Ticket queue/);
});

test('AC-11 an administrator cannot remove their own administrator role', async () => {
  const { app, db } = setup();
  const { agent, csrf } = await login(app, 'admin@example.test');
  const res = await agent.post(`/users/${userId(db, 'admin@example.test')}/role`).type('form').send({ _csrf: csrf, role: 'user' });
  assert.equal(res.status, 400);
  assert.equal(db.prepare('SELECT role FROM users WHERE email = ?').get('admin@example.test').role, 'admin');
});
