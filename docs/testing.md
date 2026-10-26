# Testing

The proposal plans functional, access control and system testing with synthetic data (timeline entry 12/10/2026), with results analysed against the requirements. This document records the plan, the results and the manual check in a browser.

## 1. Approach

- **Automated tests** use Node's built-in test runner (`node:test`) and `supertest`. Each test builds a fresh in-memory database from the synthetic seed, starts the real Express app and drives it through HTTP the way a browser would: it signs in through the login form, reads the CSRF token from the page and submits forms. The assertions check both the page returned and the rows in the database.
- **SLA unit tests** call the SLA evaluation directly with fixed times, so every state boundary is checked without waiting for real time to pass.
- **Manual browser check**: every page and control was used in a browser at phone, tablet and desktop widths and by keyboard (section 4).

Run the automated tests with `npm test`. The raw output of the last run is in `docs/test-results.txt`.

## 2. Automated test cases

| ID | What is checked | Requirement | Result |
|---|---|---|---|
| FT-01 | valid credentials sign the user in | FR-01 | Pass |
| FT-02 | wrong password and unknown email get the same error, status 401 | FR-01, NFR-01 | Pass |
| FT-03 | every page redirects a signed-out visitor to sign in | FR-01 | Pass |
| FT-04 | the session id changes at sign-in | NFR-01 | Pass |
| FT-05 | signing out ends the session | FR-01 | Pass |
| FT-06 | a form without the CSRF token is rejected and nothing is saved | NFR-01 | Pass |
| FT-07 | passwords are stored as bcrypt hashes | NFR-01 | Pass |
| FT-10 | a new ticket starts Open, unassigned, owned by its requester | FR-02 | Pass |
| FT-11 | invalid ticket input is rejected with a message per field | FR-02 | Pass |
| FT-12 | ticket text containing HTML is escaped when shown | NFR-01 | Pass |
| FT-13 | a requester's comment is saved and does not count as the SLA response | FR-09, FR-11 | Pass |
| FT-14 | the first staff comment records the SLA response time | FR-09, FR-11 | Pass |
| FT-15 | an empty comment is rejected | FR-09 | Pass |
| FT-16 | staff change status, priority, category and assignee; each change is logged | FR-04, FR-05, FR-07, FR-08 | Pass |
| FT-17 | resolving sets the resolution time; reopening clears it | FR-04, FR-11 | Pass |
| FT-18 | a ticket can only be assigned to support staff | FR-05, FR-06 | Pass |
| FT-19 | a closed ticket accepts no new comments | FR-08, FR-09 | Pass |
| FT-20 | staff changing the status of a ticket they raised themselves is not an SLA response | FR-11 | Pass |
| FT-21 | an oversized form is refused with 413, not a server error | NFR-01 | Pass |
| AC-01 | a requester's list holds only their own tickets | FR-03, FR-06 | Pass |
| AC-02 | a requester cannot open or comment on another requester's ticket (404) | FR-03, FR-06 | Pass |
| AC-03 | a requester cannot change status, priority or assignment (403) | FR-06 | Pass |
| AC-04 | the manage form is shown to staff only | FR-06 | Pass |
| AC-05 | support agents see every ticket | FR-04, FR-06 | Pass |
| AC-06 | only administrators can open user management | FR-06 | Pass |
| AC-07 | an agent cannot create accounts or change roles | FR-06 | Pass |
| AC-08 | an administrator creates a user who can then sign in | FR-06 | Pass |
| AC-09 | user creation validates input and rejects duplicate emails | FR-06 | Pass |
| AC-10 | a role change applies on the user's next request | FR-06, NFR-02 | Pass |
| AC-11 | an administrator cannot remove their own administrator role | FR-06 | Pass |
| SLA-01 | due times are creation time plus the policy hours | FR-11 | Pass |
| SLA-02 | an open target is on track, then at risk in its last quarter, then breached | FR-11 | Pass |
| SLA-03 | a target achieved on time is met, achieved late is breached | FR-11 | Pass |
| SLA-04 | the worse of the two targets is the ticket's SLA state | FR-11 | Pass |
| SLA-05 | a higher priority shortens the targets | FR-07, FR-11 | Pass |
| DB-01 | staff dashboard counts match the database | FR-10 | Pass |
| DB-02 | the requester dashboard counts only their own tickets | FR-10, FR-03 | Pass |
| DB-03 | "Needs attention" lists every active breached or at-risk ticket | FR-10, FR-11 | Pass |
| FL-01 | filters by status, priority, category and assignee return exactly the matching tickets | FR-12 | Pass |
| FL-02 | search matches title or description text | FR-12 | Pass |
| FL-03 | a filter with no matches shows the empty state | FR-12 | Pass |
| FL-04 | the SLA filter returns tickets in that state only | FR-11, FR-12 | Pass |

Total: 42 tests, 42 passed, 0 failed (run on 26 Oct 2026). FR-13 is met by design: every test and the running system use only the synthetic records in `src/seed.js`.

## 3. Requirement coverage

| Requirement | Covered by |
|---|---|
| FR-01 Authentication | FT-01 to FT-05 |
| FR-02 Create tickets | FT-10, FT-11 |
| FR-03 Track own tickets | AC-01, AC-02, DB-02 |
| FR-04 Staff update and resolve | FT-16, FT-17, AC-05 |
| FR-05 Assignment | FT-16, FT-18 |
| FR-06 Roles and permissions | AC-01 to AC-11, FT-18 |
| FR-07 Categories and priorities | FT-16, SLA-05 |
| FR-08 Status tracking and history | FT-16, FT-19 |
| FR-09 Comments | FT-13 to FT-15, FT-19 |
| FR-10 Dashboard | DB-01 to DB-03 |
| FR-11 SLA tracking | FT-13, FT-14, FT-17, FT-20, SLA-01 to SLA-05, DB-03, FL-04 |
| FR-12 Filtering | FL-01 to FL-04 |
| NFR-01 Security | FT-02, FT-04, FT-06, FT-07, FT-12, FT-21 |
| NFR-02 Role based access | AC-01 to AC-11 |
| NFR-03 Usability | manual check, section 4 |

## 4. Manual browser check (26 Oct 2026)

Run against `npm start` with the seed data, in the Chromium-based browser pane of the development environment.

| Step | Result |
|---|---|
| Sign in with a wrong password | "Email or password is incorrect." shown, no sign-in |
| Sign in as agent1 | dashboard with counts and the "Needs attention" table |
| Open an unassigned Critical ticket, set In Progress and assign to self, Save changes | "Ticket updated." shown; two entries in the activity list; response SLA changed to Met |
| Post an empty comment | browser blocks the submit, button stays active |
| Post a comment | comment appears in the activity list, page returns to it |
| Queue: status Active, assignee Unassigned, Apply filters | 3 tickets listed, "Clear filters" link shown |
| Submit an empty new ticket | per-field messages, red borders and a summary alert |
| Submit a valid new ticket | ticket page with "Ticket created." and Open status |
| Sign out | returned to the sign-in page |
| Sign in as user1 at 375px | Menu button replaces the nav; counts wrap; tables reflow into labelled blocks |
| Menu button, then Escape | menu opens, closes on Escape, focus returns to the button |
| user1 opens /users and another user's ticket | "No access" (403) and "Ticket not found" (404) pages |
| Sign in as admin, change own role to Requester | "You cannot remove your own administrator role." |
| Submit the empty add-user form | per-field messages |
| Keyboard: Tab from page load | "Skip to content" link appears first, then each nav link with a visible focus ring |
| Width sweep 360, 480, 600, 721, 780, 821, 900, 961, 1280px on dashboard, queue, ticket, new ticket, users | no horizontal scrolling at any width |
| Browser console | only the 401, 400, 403 and 404 responses caused on purpose above; no script errors |

Problems found during this check and fixed before the final run:

1. Submit buttons stretched to the full form width; now sized to their label.
2. On phones the SLA label and due time in the dashboard table broke onto separate grid rows; they now sit together.
3. On phones the role selector on the Users page shrank to one letter; it now fills the row.
4. Between 721px and 820px the queue table was wider than the screen; tables now reflow below 820px and the navigation collapses below 960px.
5. After a failed new-ticket submit the "Ticket queue" link was highlighted instead of "New ticket"; fixed.
6. A staff member commenting on a ticket they raised themselves was recorded as the service desk response; now only staff replies on other people's tickets count.

## 5. Independent code review

A second tool (OpenAI Codex, read-only) reviewed the source for access control, injection, CSRF, session, SLA and input-handling defects. It found no access control hole, no SQL injection, no XSS and no CSRF bypass. It reported three defects, each reproduced and fixed:

1. Behind an HTTPS reverse proxy with `NODE_ENV=production`, the app did not trust the proxy, so the `Secure` session cookie was never sent and nobody could sign in. The app now trusts the first proxy in production.
2. A staff member moving a ticket they had raised themselves out of Open was recorded as the SLA response (the same fault as item 6 above, on the status path). Fixed and covered by FT-20.
3. A form larger than the 100 kB limit returned a 500 error instead of 413. The error handler now keeps 4xx statuses from the body parser. Covered by FT-21.
