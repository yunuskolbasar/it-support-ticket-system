# IT Support Desk

Artefact for the project "Design and Development of a Web Based IT Support Ticket Management System" (Arden University, RES6011, project P21888).

Requesters raise IT problems as tickets and follow them; support staff prioritise, assign, update and resolve them; every ticket carries response and resolution SLA targets; a dashboard shows what needs attention.

## Run it

Requires Node.js 22.13 or later (it uses the built-in `node:sqlite` module).

```bash
npm install
```

```bash
npm start
```

Open http://localhost:3000. On first start the database (`data/tickets.db`) is empty, so the app loads the synthetic demo data. To reset the data to the original synthetic set:

```bash
npm run seed
```

Environment variables (all optional): `PORT` (default 3000), `DB_FILE` (default `data/tickets.db`), `SESSION_SECRET` (a random one is generated per start if unset, which signs everyone out on restart), `NODE_ENV=production` (marks the session cookie `Secure`, so it needs HTTPS), `TZ` for displayed times (default Europe/London).

## Demo accounts

All accounts and tickets are synthetic, as set out in the approved ethics checklist. Every account uses the password `Demo-Pass-2026`.

| Email | Role |
|---|---|
| admin@example.test | Administrator |
| agent1@example.test | Support agent |
| agent2@example.test | Support agent |
| user1@example.test | Requester |
| user2@example.test | Requester |
| user3@example.test | Requester |

Ticket times in the seed are relative to the moment the seed runs, so the SLA states (on track, at risk, breached, met) are always mixed.

## Tests

```bash
npm test
```

42 automated functional, access-control and SLA tests. See `docs/testing.md` for the mapping to requirements and the recorded results.

## Documents

- `docs/design.md`: requirements, architecture, database structure, roles, ticket workflow, SLA rules, security measures
- `docs/testing.md`: test plan, results and the manual browser check
- `docs/final-report.md`: draft of the final project report
- `DESIGN.md`: visual direction for the interface

## Project layout

```
src/
  server.js        starts the app, seeds an empty database
  app.js           Express setup, session, CSRF, error pages
  db.js            schema and connection
  seed.js          synthetic data
  sla.js           SLA evaluation
  tickets.js       ticket queries and updates
  auth.js          login, role and CSRF middleware
  routes/          auth, dashboard, tickets, users
views/             EJS templates
public/            styles.css, app.js
test/              node:test suites
```
