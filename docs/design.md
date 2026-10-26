# System design

Project P21888: Design and Development of a Web Based IT Support Ticket Management System.

This document covers the requirements taken from the approved proposal, the architecture, the database structure, the user roles, the ticket workflow, the SLA rules, the interface and the security measures.

## 1. Requirements

The functional requirements come from the objectives in the proposal. Each one is traced to tests in `docs/testing.md`.

| ID | Requirement | Source in the proposal |
|---|---|---|
| FR-01 | Users sign in with an email and password; signed-out users cannot reach any ticket page | "user authentication" |
| FR-02 | A requester creates a ticket with a title, description, category and priority | "allow users to create ... support tickets" |
| FR-03 | A requester sees and follows only their own tickets | "allow users to ... track support tickets" |
| FR-04 | Support staff see every ticket and can change its status, priority and category | "allow support staff to prioritise ... update and resolve tickets" |
| FR-05 | Support staff assign a ticket to a member of staff | "assign" |
| FR-06 | Three roles with different permissions: requester, support agent, administrator | "provide different user roles and access permissions" |
| FR-07 | Tickets are organised by category and priority level | "organise tickets using categories and priority levels" |
| FR-08 | Each ticket shows its status and a history of changes | "status tracking" |
| FR-09 | Requesters and staff add comments to a ticket | "comments" |
| FR-10 | A dashboard summarises ticket information | "create a dashboard for viewing ticket information" |
| FR-11 | Each ticket has response and resolution targets, and the system shows whether each is met, at risk or breached | "implement SLA tracking for monitoring response and resolution times" |
| FR-12 | Ticket lists can be filtered and searched | timeline, 05/10/2026: "filtering" |
| FR-13 | The system is tested with synthetic data only | methodology and data management plan |

Non-functional requirements:

| ID | Requirement |
|---|---|
| NFR-01 | Security: passwords stored as salted hashes, protection against CSRF and XSS, parameterised SQL, server-side access checks on every request (informed by the OWASP ASVS) |
| NFR-02 | Access control follows the role based model: permissions belong to roles, users get permissions only through their role (Sandhu, Ferraiolo and Kuhn, 2000) |
| NFR-03 | Usability: the interface works on phone, tablet and desktop widths, by keyboard alone, and meets WCAG AA contrast |
| NFR-04 | Simple to run: one `npm install` and `npm start`, no separate database server |

## 2. Architecture

A server-rendered web application in three layers.

```mermaid
flowchart LR
  B[Browser] -- HTTP form posts and page requests --> R[Express routes]
  R --> M[Middleware: session, CSRF, role checks]
  M --> L[Ticket and SLA logic]
  L --> D[(SQLite database)]
  R --> V[EJS views] --> B
```

| Layer | Files | Responsibility |
|---|---|---|
| Presentation | `views/*.ejs`, `public/styles.css`, `public/app.js` | HTML pages, layout, mobile menu, button busy state |
| Application | `src/app.js`, `src/auth.js`, `src/routes/*.js` | request handling, validation, sessions, CSRF, access control |
| Domain | `src/tickets.js`, `src/sla.js` | ticket queries and updates, event log, SLA evaluation |
| Data | `src/db.js`, `src/seed.js` | schema, connection, synthetic data |

Technology choices:

- **Node.js and Express**: a small, widely documented web framework; one language for the whole project.
- **SQLite through the built-in `node:sqlite` module**: a full relational database in one file, with no server to install and no native package to compile.
- **Server-rendered EJS pages**: every page works as plain HTML forms. JavaScript only adds the mobile menu and the busy state on submit buttons.
- **bcryptjs and express-session**: password hashing and signed session cookies.

## 3. Database structure

```mermaid
erDiagram
  USERS ||--o{ TICKETS : "raises (requester_id)"
  USERS ||--o{ TICKETS : "is assigned (assignee_id)"
  CATEGORIES ||--o{ TICKETS : groups
  SLA_POLICIES ||--o{ TICKETS : "sets targets by priority"
  TICKETS ||--o{ COMMENTS : has
  TICKETS ||--o{ TICKET_EVENTS : logs
  USERS ||--o{ COMMENTS : writes
  USERS ||--o{ TICKET_EVENTS : performs

  USERS {
    int id PK
    text name
    text email UK
    text password_hash
    text role
    text created_at
  }
  CATEGORIES {
    int id PK
    text name UK
  }
  SLA_POLICIES {
    text priority PK
    int response_hours
    int resolution_hours
  }
  TICKETS {
    int id PK
    text title
    text description
    int category_id FK
    text priority FK
    text status
    int requester_id FK
    int assignee_id FK
    text created_at
    text updated_at
    text first_response_at
    text resolved_at
  }
  COMMENTS {
    int id PK
    int ticket_id FK
    int author_id FK
    text body
    text created_at
  }
  TICKET_EVENTS {
    int id PK
    int ticket_id FK
    int actor_id FK
    text field
    text old_value
    text new_value
    text created_at
  }
```

CHECK constraints limit `users.role` to `user`, `agent`, `admin` and `tickets.status` to the five statuses. Foreign keys are enforced (`PRAGMA foreign_keys = ON`). Times are stored as ISO 8601 UTC strings.

## 4. Roles and permissions

| Action | Requester | Support agent | Administrator |
|---|---|---|---|
| Sign in, see dashboard | yes | yes | yes |
| Create a ticket | yes | yes | yes |
| See a ticket | own only | all | all |
| Comment on a ticket | own only | all | all |
| Change status, priority, category | no | yes | yes |
| Assign a ticket | no | yes (to staff) | yes (to staff) |
| Create accounts, change roles | no | no | yes |

The checks run on the server for every request (`requireLogin`, `requireRole` and `loadVisibleTicket`). A requester who asks for another requester's ticket gets the same 404 page as for a ticket that does not exist, so ticket numbers do not reveal which tickets exist. The role is read from the database on every request, so a role change takes effect at once. An administrator cannot remove their own administrator role, which keeps at least one account able to manage users.

## 5. Ticket workflow

```mermaid
stateDiagram-v2
  [*] --> Open: requester submits
  Open --> InProgress: staff picks up
  Open --> OnHold
  InProgress --> OnHold: waiting on parts or the requester
  OnHold --> InProgress
  InProgress --> Resolved: fix applied
  Resolved --> Closed: confirmed
  Resolved --> InProgress: reopened
  Closed --> [*]
```

Staff may set any status from the manage form; the diagram shows the expected path. Every change of status, priority, category or assignee is written to `ticket_events` with the old value, the new value, who made it and when, and appears in the ticket's activity list. A closed ticket accepts no more comments; the requester is pointed to a new ticket instead.

## 6. SLA rules

| Priority | Response target | Resolution target |
|---|---|---|
| Critical | 1 hour | 4 hours |
| High | 4 hours | 24 hours |
| Medium | 8 hours | 72 hours |
| Low | 24 hours | 120 hours |

These targets are design values chosen for the synthetic data and stored in `sla_policies`; an organisation would replace them with its own.

- **Response** is achieved by the first staff comment or the first status change away from Open, whichever comes first. A comment by the requester, or by a staff member on a ticket they raised themselves, does not count.
- **Resolution** is achieved when the ticket is set to Resolved or Closed. Reopening clears the resolution time, so the resolution target runs again.
- Due times are counted in calendar hours from ticket creation. Changing the priority recalculates both due times from the creation time.
- Each target is in one of four states: **Met** (achieved by the due time), **Breached** (achieved late, or not achieved and past due), **At risk** (not achieved and less than 25% of the window left), **On track** (otherwise). A ticket's overall SLA state is the worse of its two targets.

## 7. Interface

| Page | Purpose |
|---|---|
| Sign in | email and password form |
| Dashboard | counts of active, unassigned, assigned-to-me, breached and at-risk tickets (each a link to the filtered queue); a "Needs attention" table of active breached or at-risk tickets, breached first then by nearest due time; counts by status, priority and category |
| Ticket queue / My tickets | filter by search text, status, priority, category, assignee and SLA state |
| Ticket | description, activity (comments and changes), comment form, details, SLA targets, and for staff the manage form |
| Report a problem | new ticket form |
| Users | administrator only: accounts, role changes, new accounts |

Every data view has an empty state that says why it is empty and what to do next, server-side validation messages next to each field, and error pages for 403, 404 and 500. Submit buttons switch to a "Saving..." label while the form is sent. Below 960px the navigation moves behind a labelled Menu button; below 820px tables reflow into one labelled block per row. The visual direction is recorded in `DESIGN.md`.

## 8. Security measures

The OWASP Application Security Verification Standard (OWASP Foundation, 2025) was used as a checklist for the areas below.

| Area | Measure | Where |
|---|---|---|
| Password storage | bcrypt with cost 10, per-password salt | `src/seed.js`, `src/routes/users.js` |
| Login | same message for unknown email and wrong password; minimum 12 characters for new passwords | `src/routes/auth.js`, `src/routes/users.js` |
| Session | new session id on sign-in, session destroyed on sign-out, `HttpOnly` and `SameSite=Lax` cookie, `Secure` in production (the app trusts the first reverse proxy for HTTPS), 8 hour lifetime | `src/app.js`, `src/routes/auth.js` |
| CSRF | synchronizer token per session, checked on every POST with a constant-time comparison | `src/auth.js` |
| Access control | server-side role and ownership checks on every route | `src/auth.js`, `src/routes/*.js` |
| SQL injection | prepared statements with bound parameters everywhere; the only dynamic SQL is a SET list built from fixed column names | `src/tickets.js` |
| XSS | EJS escapes all user text (`<%= %>`); unescaped output is used only for markup the server builds | `views/` |
| Input validation | length and allowed-value checks on every form field, request body limited to 100 kB (larger forms get a 413 page) | `src/routes/*.js`, `src/app.js` |
| Information leakage | `X-Powered-By` header removed; error pages show no stack traces | `src/app.js` |

## 9. Known limitations

- SLA targets use calendar hours. There are no working-hour calendars, holidays, or pausing while a ticket is On Hold.
- Sessions are kept in memory, so a restart signs everyone out. A shared session store would be needed for more than one server process.
- There is no login rate limiting or account lockout.
- Categories and SLA targets are set in the seed data; there is no screen to edit them.
- There are no email notifications; users check the ticket page for replies.
