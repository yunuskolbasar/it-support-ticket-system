const test = require('node:test');
const assert = require('node:assert/strict');
const { setup, login, userId } = require('./helpers');
const { listTickets } = require('../src/tickets');

const countFrom = (html, label) => Number(html.match(new RegExp(`<span class="count-value">(\\d+)</span> ${label}`))[1]);

test('DB-01 dashboard counts match the database', async () => {
  const { app, db } = setup();
  const { agent } = await login(app, 'agent1@example.test');
  const html = (await agent.get('/dashboard').expect(200)).text;
  const active = db.prepare("SELECT COUNT(*) AS n FROM tickets WHERE status NOT IN ('Resolved', 'Closed')").get().n;
  const unassigned = db.prepare("SELECT COUNT(*) AS n FROM tickets WHERE status NOT IN ('Resolved', 'Closed') AND assignee_id IS NULL").get().n;
  const mine = db.prepare("SELECT COUNT(*) AS n FROM tickets WHERE status NOT IN ('Resolved', 'Closed') AND assignee_id = ?").get(userId(db, 'agent1@example.test')).n;
  assert.equal(countFrom(html, 'active'), active);
  assert.equal(countFrom(html, 'unassigned'), unassigned);
  assert.equal(countFrom(html, 'assigned to you'), mine);
});

test('DB-02 the requester dashboard counts only their own tickets', async () => {
  const { app, db } = setup();
  const { agent } = await login(app, 'user1@example.test');
  const html = (await agent.get('/dashboard').expect(200)).text;
  const active = db.prepare("SELECT COUNT(*) AS n FROM tickets WHERE status NOT IN ('Resolved', 'Closed') AND requester_id = ?").get(userId(db, 'user1@example.test')).n;
  assert.equal(countFrom(html, 'active'), active);
  assert.ok(!html.includes('unassigned'));
});

test('DB-03 needs attention lists only active breached or at-risk tickets', async () => {
  const { app, db } = setup();
  const staff = db.prepare("SELECT * FROM users WHERE email = 'agent1@example.test'").get();
  const expected = listTickets(db, { user: staff, staff: true, filters: { status: 'active' } })
    .filter((t) => t.slaWorst === 'breached' || t.slaWorst === 'at_risk');
  assert.ok(expected.length > 0, 'seed data should contain tickets that need attention');
  const { agent } = await login(app, 'agent1@example.test');
  const html = (await agent.get('/dashboard')).text;
  const section = html.slice(html.indexOf('Needs attention'), html.indexOf('All tickets by status'));
  for (const t of expected) assert.ok(section.includes(t.title), t.title);
});

test('FL-01 filters narrow the queue by status, priority, category and assignee', async () => {
  const { app, db } = setup();
  const { agent } = await login(app, 'agent1@example.test');
  const check = async (query, where, params = []) => {
    const html = (await agent.get(`/tickets?${query}`).expect(200)).text;
    const inside = db.prepare(`SELECT title FROM tickets WHERE ${where}`).all(...params);
    const outside = db.prepare(`SELECT title FROM tickets WHERE NOT (${where})`).all(...params);
    for (const t of inside) assert.ok(html.includes(t.title), `${query}: ${t.title} missing`);
    for (const t of outside) assert.ok(!html.includes(t.title), `${query}: ${t.title} should be filtered out`);
  };
  await check('status=Open', "status = 'Open'");
  await check('priority=High', "priority = 'High'");
  await check('category=1', 'category_id = 1');
  await check('assignee=none', 'assignee_id IS NULL');
  await check('assignee=me', 'assignee_id IS NOT NULL AND assignee_id = ?', [userId(db, 'agent1@example.test')]);
  await check('status=active', "status NOT IN ('Resolved', 'Closed')");
});

test('FL-02 search matches title or description text', async () => {
  const { app } = setup();
  const { agent } = await login(app, 'agent1@example.test');
  const html = (await agent.get('/tickets?q=VPN').expect(200)).text;
  assert.match(html, /VPN disconnects every few minutes/);
  assert.match(html, /1 ticket</);
});

test('FL-03 a filter with no matches shows the empty state', async () => {
  const { app } = setup();
  const { agent } = await login(app, 'agent1@example.test');
  const html = (await agent.get('/tickets?q=nothing-matches-this').expect(200)).text;
  assert.match(html, /No tickets match these filters/);
});

test('FL-04 the SLA filter returns tickets in that state only', async () => {
  const { app, db } = setup();
  const staff = db.prepare("SELECT * FROM users WHERE email = 'agent1@example.test'").get();
  const all = listTickets(db, { user: staff, staff: true });
  const { agent } = await login(app, 'agent1@example.test');
  const html = (await agent.get('/tickets?sla=met').expect(200)).text;
  for (const t of all) assert.equal(html.includes(t.title), t.slaWorst === 'met', t.title);
});
