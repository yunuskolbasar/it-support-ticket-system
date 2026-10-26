const request = require('supertest');
const { openDatabase } = require('../src/db');
const { seed, DEMO_PASSWORD } = require('../src/seed');
const { createApp } = require('../src/app');

function setup() {
  const db = openDatabase(':memory:');
  seed(db);
  const app = createApp({ db, sessionSecret: 'test-secret' });
  return { db, app };
}

function csrfFrom(html) {
  const match = html.match(/name="_csrf" value="([^"]+)"/);
  if (!match) throw new Error('No CSRF token in page');
  return match[1];
}

// Signs in through the real login form and returns the agent plus a fresh CSRF token.
async function login(app, email, password = DEMO_PASSWORD) {
  const agent = request.agent(app);
  const page = await agent.get('/login');
  await agent.post('/login').type('form').send({ _csrf: csrfFrom(page.text), email, password }).expect(302);
  const dash = await agent.get('/dashboard').expect(200);
  return { agent, csrf: csrfFrom(dash.text) };
}

function userId(db, email) {
  return db.prepare('SELECT id FROM users WHERE email = ?').get(email).id;
}

function ticketOf(db, email) {
  return db.prepare('SELECT * FROM tickets WHERE requester_id = ? ORDER BY id LIMIT 1').get(userId(db, email));
}

module.exports = { setup, login, csrfFrom, userId, ticketOf, request, DEMO_PASSWORD };
