const test = require('node:test');
const assert = require('node:assert/strict');
const { setup, login, csrfFrom, request, DEMO_PASSWORD } = require('./helpers');

test('FT-01 valid credentials sign the user in', async () => {
  const { app } = setup();
  const { agent } = await login(app, 'user1@example.test');
  const res = await agent.get('/dashboard').expect(200);
  assert.match(res.text, /Chris Novak/);
});

test('FT-02 wrong password and unknown email get the same error', async () => {
  const { app } = setup();
  const agent = request.agent(app);
  const csrf = csrfFrom((await agent.get('/login')).text);
  const wrong = await agent.post('/login').type('form').send({ _csrf: csrf, email: 'user1@example.test', password: 'not-the-password' });
  const unknown = await agent.post('/login').type('form').send({ _csrf: csrf, email: 'nobody@example.test', password: DEMO_PASSWORD });
  assert.equal(wrong.status, 401);
  assert.equal(unknown.status, 401);
  assert.match(wrong.text, /Email or password is incorrect/);
  assert.match(unknown.text, /Email or password is incorrect/);
});

test('FT-03 pages need a signed-in user', async () => {
  const { app } = setup();
  for (const path of ['/dashboard', '/tickets', '/tickets/new', '/tickets/1', '/users']) {
    const res = await request(app).get(path);
    assert.equal(res.status, 302, path);
    assert.equal(res.headers.location, '/login', path);
  }
});

test('FT-04 the session id changes at sign-in', async () => {
  const { app } = setup();
  const agent = request.agent(app);
  const page = await agent.get('/login');
  const before = page.headers['set-cookie'][0].split(';')[0];
  const res = await agent.post('/login').type('form').send({ _csrf: csrfFrom(page.text), email: 'user1@example.test', password: DEMO_PASSWORD });
  const after = res.headers['set-cookie'][0].split(';')[0];
  assert.notEqual(before, after);
});

test('FT-05 signing out ends the session', async () => {
  const { app } = setup();
  const { agent, csrf } = await login(app, 'user1@example.test');
  await agent.post('/logout').type('form').send({ _csrf: csrf }).expect(302);
  const res = await agent.get('/dashboard');
  assert.equal(res.headers.location, '/login');
});

test('FT-06 a form without the CSRF token is rejected', async () => {
  const { app, db } = setup();
  const { agent } = await login(app, 'user1@example.test');
  const before = db.prepare('SELECT COUNT(*) AS n FROM tickets').get().n;
  const res = await agent.post('/tickets').type('form').send({ title: 'No token here', description: 'This request has no CSRF token.', category: '1', priority: 'Low' });
  assert.equal(res.status, 403);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM tickets').get().n, before);
});

test('FT-07 passwords are stored as bcrypt hashes', () => {
  const { db } = setup();
  for (const { password_hash } of db.prepare('SELECT password_hash FROM users').all()) {
    assert.match(password_hash, /^\$2[aby]\$10\$/);
    assert.ok(!password_hash.includes(DEMO_PASSWORD));
  }
});
