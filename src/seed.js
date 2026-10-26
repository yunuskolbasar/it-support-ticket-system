// Synthetic data only: every person, email address and ticket below is fictional.
const bcrypt = require('bcryptjs');
const { openDatabase, defaultDatabasePath } = require('./db');

const DEMO_PASSWORD = 'Demo-Pass-2026';

const CATEGORIES = ['Hardware', 'Software', 'Network', 'Account and access', 'Email'];

const SLA_POLICIES = [
  { priority: 'Critical', response_hours: 1, resolution_hours: 4 },
  { priority: 'High', response_hours: 4, resolution_hours: 24 },
  { priority: 'Medium', response_hours: 8, resolution_hours: 72 },
  { priority: 'Low', response_hours: 24, resolution_hours: 120 },
];

const USERS = [
  { name: 'Morgan Hale', email: 'admin@example.test', role: 'admin' },
  { name: 'Sam Okafor', email: 'agent1@example.test', role: 'agent' },
  { name: 'Lena Brandt', email: 'agent2@example.test', role: 'agent' },
  { name: 'Chris Novak', email: 'user1@example.test', role: 'user' },
  { name: 'Aisha Rahman', email: 'user2@example.test', role: 'user' },
  { name: 'Tom Ellery', email: 'user3@example.test', role: 'user' },
];

// Offsets are hours before "now", so SLA states stay varied whenever the seed runs.
const TICKETS = [
  {
    title: 'Laptop will not power on', category: 'Hardware', priority: 'High', requester: 'user1',
    description: 'My laptop shows no lights when I press the power button. It was working yesterday and was left charging overnight.',
    createdAgo: 30, assignee: 'agent1', status: 'In Progress', respondedAgo: 28,
    comments: [
      { by: 'agent1', ago: 28, body: 'Please bring the laptop and charger to the service desk. I will test it with a spare charger.' },
      { by: 'user1', ago: 27, body: 'Dropped it off at reception.' },
    ],
  },
  {
    title: 'VPN disconnects every few minutes', category: 'Network', priority: 'Critical', requester: 'user2',
    description: 'When working from home the VPN client drops the connection roughly every five minutes and I lose access to the shared drive.',
    createdAgo: 3, assignee: 'agent2', status: 'In Progress', respondedAgo: 2.5,
    comments: [{ by: 'agent2', ago: 2.5, body: 'Looking at the VPN gateway logs for your account now.' }],
  },
  {
    title: 'Password reset for finance system', category: 'Account and access', priority: 'Medium', requester: 'user3',
    description: 'My finance system password expired and the self-service reset link returns an error.',
    createdAgo: 50, assignee: 'agent1', status: 'Resolved', respondedAgo: 45, resolvedAgo: 40,
    comments: [
      { by: 'agent1', ago: 45, body: 'I have reset the password and sent a temporary one to your email.' },
      { by: 'user3', ago: 41, body: 'Thanks, I can log in again.' },
    ],
  },
  {
    title: 'Request for drawing software licence', category: 'Software', priority: 'Low', requester: 'user1',
    description: 'I need the diagram editor installed for the new network documentation work.',
    createdAgo: 6, assignee: null, status: 'Open',
  },
  {
    title: 'Shared mailbox not visible in mail client', category: 'Email', priority: 'Medium', requester: 'user2',
    description: 'The team shared mailbox disappeared from my mail client after the last update.',
    createdAgo: 12, assignee: null, status: 'Open',
  },
  {
    title: 'Printer on second floor jams constantly', category: 'Hardware', priority: 'Low', requester: 'user3',
    description: 'The printer next to the kitchen jams on almost every double-sided print job.',
    createdAgo: 140, assignee: 'agent2', status: 'On Hold', respondedAgo: 100,
    comments: [{ by: 'agent2', ago: 100, body: 'A replacement roller has been ordered. Putting this on hold until it arrives.' }],
  },
  {
    title: 'Cannot access HR portal', category: 'Account and access', priority: 'High', requester: 'user1',
    description: 'The HR portal says my account has no permission to view payslips.',
    createdAgo: 5, assignee: null, status: 'Open',
  },
  {
    title: 'Wi-Fi drops in meeting room B', category: 'Network', priority: 'Medium', requester: 'user2',
    description: 'Laptops in meeting room B lose Wi-Fi during video calls.',
    createdAgo: 90, assignee: 'agent1', status: 'Closed', respondedAgo: 85, resolvedAgo: 60,
    comments: [{ by: 'agent1', ago: 60, body: 'The access point in room B was replaced. Closing after confirmation from the team.' }],
  },
  {
    title: 'Email attachments blocked', category: 'Email', priority: 'High', requester: 'user3',
    description: 'Attachments from an external supplier are being stripped from incoming emails.',
    createdAgo: 20, assignee: 'agent2', status: 'In Progress', respondedAgo: 19,
    comments: [{ by: 'agent2', ago: 19, body: 'The filter flagged the file type. Checking whether an exception is allowed.' }],
  },
  {
    title: 'Monitor flickering', category: 'Hardware', priority: 'Low', requester: 'user1',
    description: 'My second monitor flickers when the screen is mostly white.',
    createdAgo: 30, assignee: 'agent1', status: 'Open',
  },
  {
    title: 'Spreadsheet application crashes on start', category: 'Software', priority: 'Critical', requester: 'user2',
    description: 'The spreadsheet application closes immediately after the splash screen, so I cannot open the monthly report.',
    createdAgo: 0.8, assignee: null, status: 'Open',
  },
  {
    title: 'New starter account setup', category: 'Account and access', priority: 'Medium', requester: 'user3',
    description: 'A new team member starts next Monday and needs network, email and shared drive access.',
    createdAgo: 70, assignee: 'agent2', status: 'Resolved', respondedAgo: 69, resolvedAgo: 2,
    comments: [{ by: 'agent2', ago: 2, body: 'Accounts are created and the welcome sheet has been sent to the line manager.' }],
  },
];

function seed(db, { now = Date.now() } = {}) {
  const iso = (hoursAgo) => new Date(now - hoursAgo * 3600 * 1000).toISOString();
  const passwordHash = bcrypt.hashSync(DEMO_PASSWORD, 10);

  db.exec('DELETE FROM ticket_events; DELETE FROM comments; DELETE FROM tickets; DELETE FROM users; DELETE FROM categories; DELETE FROM sla_policies;');

  const insertCategory = db.prepare('INSERT INTO categories (name) VALUES (?)');
  const categoryIds = {};
  for (const name of CATEGORIES) categoryIds[name] = insertCategory.run(name).lastInsertRowid;

  const insertPolicy = db.prepare('INSERT INTO sla_policies (priority, response_hours, resolution_hours) VALUES (?, ?, ?)');
  for (const p of SLA_POLICIES) insertPolicy.run(p.priority, p.response_hours, p.resolution_hours);

  const insertUser = db.prepare('INSERT INTO users (name, email, password_hash, role, created_at) VALUES (?, ?, ?, ?, ?)');
  const userIds = {};
  for (const u of USERS) {
    userIds[u.email.split('@')[0]] = insertUser.run(u.name, u.email, passwordHash, u.role, iso(200)).lastInsertRowid;
  }

  const insertTicket = db.prepare(`INSERT INTO tickets
    (title, description, category_id, priority, status, requester_id, assignee_id, created_at, updated_at, first_response_at, resolved_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`);
  const insertComment = db.prepare('INSERT INTO comments (ticket_id, author_id, body, created_at) VALUES (?, ?, ?, ?)');
  const insertEvent = db.prepare('INSERT INTO ticket_events (ticket_id, actor_id, field, old_value, new_value, created_at) VALUES (?, ?, ?, ?, ?, ?)');

  for (const t of TICKETS) {
    const lastActivity = Math.min(t.createdAgo, t.resolvedAgo ?? Infinity, ...(t.comments || []).map((c) => c.ago));
    const id = insertTicket.run(
      t.title, t.description, categoryIds[t.category], t.priority, t.status,
      userIds[t.requester], t.assignee ? userIds[t.assignee] : null,
      iso(t.createdAgo), iso(lastActivity),
      t.respondedAgo != null ? iso(t.respondedAgo) : null,
      t.resolvedAgo != null ? iso(t.resolvedAgo) : null,
    ).lastInsertRowid;

    if (t.assignee) insertEvent.run(id, userIds[t.assignee], 'assignee', null, USERS.find((u) => u.email.startsWith(t.assignee + '@')).name, iso(t.respondedAgo ?? t.createdAgo));
    if (t.status !== 'Open') insertEvent.run(id, userIds[t.assignee], 'status', 'Open', t.status, iso(t.resolvedAgo ?? t.respondedAgo));
    for (const c of t.comments || []) insertComment.run(id, userIds[c.by], c.body, iso(c.ago));
  }
}

if (require.main === module) {
  const file = defaultDatabasePath();
  const db = openDatabase(file);
  seed(db);
  db.close();
  console.log(`Seeded synthetic data into ${file}`);
}

module.exports = { seed, DEMO_PASSWORD };
