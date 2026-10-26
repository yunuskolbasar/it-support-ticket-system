# Design and Development of a Web Based IT Support Ticket Management System

Final project report (draft)

Student: Miss. Meryem Kolbasar (25220439)
Supervisor: Dr. Usman Akhtar
Module: RES6011, BSc (Hons) Computing, Arden University
Project reference: P21888

> Draft note: text in square brackets marks places the author should complete or check against the sources before submission: page numbers, direct readings of the papers, word count and any university template headings.

## Abstract

IT support requests often arrive through email, phone calls and conversations in passing, which makes them hard to record, prioritise and follow. This project designed and built a web based ticket management system that brings those requests into one place. Requesters raise tickets and follow their progress; support staff prioritise, assign, update and resolve them; each ticket carries a response target and a resolution target based on its priority, and the system shows whether each target is met, at risk or breached. A dashboard lists the active tickets that need attention first. The system was built with Node.js, Express and SQLite, using role based access control and security measures taken from the OWASP Application Security Verification Standard. It was evaluated with 42 automated functional, access control and SLA tests, a manual check in a browser and an independent code review, all on synthetic data. Every test passed; the manual check and the review found nine problems between them, all fixed before the final run. The project shows that a small, centralised system can give each request a single record, a clear owner, a visible state and a measurable deadline.

## 1. Introduction

### 1.1 Background and problem

When IT support is handled through separate communication channels, information about a single problem ends up spread across inboxes, chat threads and memory. Requests can be missed or handled twice, nobody can see who is working on what, and there is no record of how long a request waited. A ticket management system addresses this by turning each request into one record with an owner, a status and a history.

### 1.2 Aim

To design and develop a web based IT support ticket management system that provides a central place for managing technical support requests.

### 1.3 Objectives

1. Allow users to create and track support tickets.
2. Allow support staff to prioritise, assign, update and resolve tickets.
3. Provide different user roles and access permissions.
4. Organise tickets using categories and priority levels.
5. Provide status tracking and comments.
6. Create a dashboard for viewing ticket information.
7. Implement SLA tracking for monitoring response and resolution times.

### 1.4 Research question

How can a centralised web based ticket management system improve the organisation, tracking and management of IT support requests?

### 1.5 Scope

The project delivers a working system and its design and testing documentation. It does not include email integration, automatic ticket classification, a knowledge base or reporting beyond the dashboard. No real users or organisational data were involved.

## 2. Literature review

[Expand each subsection with your own reading of the sources, including page references.]

### 2.1 IT service desks and their problems

Jäntti, Shrestha and Cater-Steel (2012) studied an IT service desk in a case study and looked at how its processes and tools could be improved. [Summarise the specific problems the case organisation had, for example in how requests were recorded, classified and followed up, and the improvements the authors proposed.] Their work supports two decisions in this project: every request must be recorded in one place with a category and a priority, and its progress must be visible to both the requester and the support team.

### 2.2 Help desk systems and automation

Al-Hawari and Barham (2021) describe a help desk system for IT service management that uses machine learning. [Summarise what the system automates, for example classifying or routing incoming requests, how it was evaluated and what the authors found.] Their work shows where help desk systems are heading. This project deliberately keeps classification manual: the requester picks a category and priority and staff can correct them. A reliable, simple manual workflow comes first, and automatic classification is listed as future work (section 9).

### 2.3 Role based access control

Sandhu, Ferraiolo and Kuhn (2000) set out the NIST model for role based access control (RBAC). In RBAC, permissions are attached to roles and users receive permissions only through the roles they are assigned, which makes access easier to manage and review than permissions granted to each person. The model is described in levels, starting from flat RBAC and adding role hierarchies, constraints and review features. [Check and describe the levels in your own words.] This project uses flat RBAC with three roles (requester, support agent, administrator). The administrator role holds every support agent permission plus account management, which resembles a simple hierarchy but is implemented as a list of roles allowed on each route.

### 2.4 Web application security

The OWASP Application Security Verification Standard (OWASP Foundation, 2025) is a catalogue of security requirements for web applications, grouped by area such as authentication, session management, access control and input handling, at increasing levels of assurance. [State which version and level you used as the reference.] It was used in this project as a checklist during design (section 5.6) rather than as a formal verification.

### 2.5 Summary

The literature points to three needs that guided the design: a single record per request with clear classification and visible progress, access control that is easy to reason about, and security built in from the start. Time-based service targets (SLAs) are the means of making "how long did this take" measurable.

## 3. Methodology

The project followed a software design and development approach supported by secondary research, as set out in the approved proposal. Secondary sources (academic literature and technical documentation) were used to identify requirements and support design decisions. No primary data was collected and no participants were recruited.

Development followed the planned timeline: requirements (31/08), design (07/09), backend, database and authentication (14/09), frontend and ticket functions (21/09), roles, assignment, categories, priorities and status (28/09), SLA, dashboard and filtering (05/10), integration and testing (12/10), evaluation and fixes (19/10), and the report (26/10).

Synthetic data was created for development and testing: six fictional users across the three roles, five categories, four SLA policies and twelve tickets with comments and change history. The ticket times are set relative to the moment the data is loaded, so every SLA state is always present in the data.

The system was evaluated through functional testing. Each requirement was traced to one or more automated tests, and the results were compared with the requirements (section 7).

## 4. Requirements

The objectives were turned into thirteen functional requirements (FR-01 to FR-13) and four non-functional requirements covering security, role based access, usability and ease of running. The full list with its source in the proposal is in `docs/design.md`, section 1. In summary:

- authentication for all pages (FR-01);
- ticket creation and tracking by requesters, restricted to their own tickets (FR-02, FR-03);
- updating, assigning and resolving by support staff (FR-04, FR-05);
- three roles with different permissions (FR-06);
- categories and priority levels (FR-07);
- status tracking with a change history, and comments (FR-08, FR-09);
- a dashboard (FR-10);
- response and resolution SLA tracking (FR-11);
- filtering and search (FR-12);
- synthetic data only (FR-13).

## 5. Design

### 5.1 Architecture

The system is a server-rendered web application. Express routes receive page requests and form posts, middleware handles the session, CSRF check and role check, a small domain layer handles ticket updates and SLA evaluation, and an SQLite database stores the data. EJS templates produce the HTML. The architecture diagram is in `docs/design.md`, section 2.

Server rendering was chosen because every function works through plain HTML forms, which keeps the system simple to test and usable without client-side scripting. SQLite, used through Node's built-in module, gives a relational database with foreign keys and constraints without a database server to install.

### 5.2 Database

Six tables: users, categories, sla_policies, tickets, comments and ticket_events. A ticket references its category, its priority's SLA policy, its requester and an optional assignee. Comments and change events both belong to a ticket and record who wrote or made them and when. The entity relationship diagram is in `docs/design.md`, section 3.

The ticket_events table answers the "status tracking" objective: every change of status, priority, category or assignee is stored with the old and new values, so each ticket has a full history.

### 5.3 Roles

| Action | Requester | Support agent | Administrator |
|---|---|---|---|
| Create a ticket | yes | yes | yes |
| See and comment on a ticket | own only | all | all |
| Change status, priority, category, assignee | no | yes | yes |
| Manage accounts and roles | no | no | yes |

All checks run on the server for each request, and the user's role is read from the database each time, so a role change applies immediately.

### 5.4 Ticket workflow

Tickets move through Open, In Progress, On Hold, Resolved and Closed. Resolved tickets can be reopened. Closed tickets accept no further comments.

### 5.5 SLA tracking

Each priority has a response target and a resolution target (Critical 1 h / 4 h, High 4 h / 24 h, Medium 8 h / 72 h, Low 24 h / 120 h). The response target is achieved by the first reply or status change from support staff; the resolution target by setting the ticket to Resolved or Closed. Each target is shown as Met, On track, At risk (less than a quarter of the time left) or Breached. These targets are design values for the synthetic data, not figures taken from a real organisation.

### 5.6 Security

Measures taken from the ASVS areas: bcrypt password hashing; the same error message for unknown email and wrong password; a new session id at sign-in; HttpOnly, SameSite cookies; CSRF tokens on every form; prepared SQL statements; output escaping in every template; length and allowed-value validation on every field; and server-side access checks on every route. Details and file locations are in `docs/design.md`, section 8.

### 5.7 Interface

Six pages: sign in, dashboard, ticket list, ticket detail, new ticket and user management. The dashboard's main element is a "Needs attention" table of active tickets that have breached or are close to an SLA target, ordered with breached tickets first. The interface works at phone, tablet and desktop widths, can be used by keyboard alone, and its colours meet WCAG AA contrast; every SLA colour is paired with a text label.

## 6. Implementation

The system was written in JavaScript on Node.js with Express 5, EJS templates, express-session and bcryptjs. Key points:

- **Ticket visibility** is enforced in one function used by every ticket route: it loads the ticket and returns the same 404 page whether the ticket does not exist or belongs to someone else, so ticket numbers do not reveal which tickets exist.
- **SLA evaluation** is calculated when a page is shown rather than stored, so a change of priority immediately moves both due times.
- **Change history** is written in the same function that applies a change, so every update through the interface is logged.
- **Filtering** builds a parameterised SQL query from the chosen filters; the SLA filter is applied after evaluation because SLA state depends on the current time.

The source layout and instructions for running the system are in `README.md`.

## 7. Testing and evaluation

### 7.1 Automated tests

Forty-two automated tests were written with Node's test runner. They start the real application against a fresh copy of the synthetic data and use it through HTTP as a browser would, then check both the page and the database. The tests fall into five groups: authentication and session (7), ticket functions (12), access control (11), SLA rules (5) and dashboard and filtering (7). All 42 tests passed. Each test and the requirement it covers are listed in `docs/testing.md`; every functional requirement is covered by at least one test.

### 7.2 Manual check

The system was also used in a browser as each role, at phone, tablet and desktop widths and by keyboard. This found six problems that the automated tests could not see or had not anticipated:

1. buttons stretched across the full form width;
2. SLA labels and due times split apart in the phone layout of the dashboard;
3. the role selector on the Users page shrank to one letter on phones;
4. the ticket list was wider than the screen between 721 px and 820 px;
5. the wrong navigation item was highlighted after a failed form submit;
6. a staff member commenting on a ticket they had raised themselves was counted as the service desk's response.

All six were fixed and the full test suite was run again with every test passing. The last item is a logic error found only by using the system in a realistic way, which supports combining automated tests with hands-on checks.

### 7.3 Independent code review

The source was then reviewed by a second tool (OpenAI Codex, read-only) for access control, injection, CSRF, session, SLA and input-handling defects. It found no access control hole, injection or CSRF bypass, and reported three defects: the secure session cookie was not sent behind an HTTPS reverse proxy in production; the self-raised ticket fault from item 6 also existed on the status-change path; and an oversized form returned a server error (500) instead of 413. All three were reproduced, fixed and, where testable in the suite, covered by new tests (FT-20, FT-21).

### 7.4 Evaluation against the objectives

| Objective | Met | Evidence |
|---|---|---|
| Create and track tickets | yes | FT-10, FT-11, AC-01, AC-02 |
| Prioritise, assign, update, resolve | yes | FT-16 to FT-18, AC-05 |
| Roles and access permissions | yes | AC-01 to AC-11 |
| Categories and priority levels | yes | FT-16, SLA-05 |
| Status tracking and comments | yes | FT-13 to FT-16, FT-19 |
| Dashboard | yes | DB-01 to DB-03 |
| SLA tracking of response and resolution | yes | SLA-01 to SLA-05, FT-13, FT-14, FT-17, FT-20 |

### 7.5 Limitations

- Testing used synthetic data and a single tester; the system was not tried by real support staff, so usability claims rest on the manual check, not on user feedback.
- SLA targets use calendar hours, with no working-hour calendars and no pause while a ticket is On Hold.
- Sessions are held in memory, and there is no login rate limiting.
- Categories and SLA targets cannot be edited from the interface.
- There are no email notifications.

## 8. Discussion

The research question asked how a centralised web based ticket management system can improve the organisation, tracking and management of IT support requests. Within the limits of a functional evaluation on synthetic data, the built system suggests three answers.

**Organisation.** Every request becomes one record with a category, a priority and an owner. Staff can filter the whole queue by any of these, and unassigned work is one click away from the dashboard. This replaces requests spread across channels with a single list.

**Tracking.** Each ticket carries its own history of comments and changes, visible to the requester and to staff. A requester no longer has to ask what is happening; the ticket page shows it.

**Management.** SLA targets turn "this is taking a while" into a measured state. The dashboard puts breached and at-risk tickets first, so staff can see which ticket to pick up next.

These conclusions concern what the system makes possible. Whether a real team would work faster with it would need a study with real users, which was outside the approved scope of this project.

## 9. Conclusion and future work

The project met its aim and all seven objectives: it delivered a working ticket management system with authentication, three roles, ticket creation and management, assignment, categories and priorities, status tracking with history, comments, SLA tracking and a dashboard, all tested on synthetic data.

Possible next steps:

- working-hour SLA calendars and pausing targets while a ticket is On Hold;
- email notifications for new replies and approaching deadlines;
- screens for administrators to edit categories and SLA targets;
- automatic suggestion of a category or priority from the ticket text, following the direction of Al-Hawari and Barham (2021);
- a persistent session store, login rate limiting and account lockout;
- an evaluation with real support staff, which would need new ethical approval because it would involve participants.

## 10. Ethics and data management

The project was approved as medium risk on 07 Sep 2026 (reference P21888). As set out in the approved checklist, no primary data was collected and no participants were recruited. All users, tickets, comments and other records are synthetic and fictional, with email addresses on the reserved `example.test` domain. Source code and test data are kept on password protected devices and in a private version control repository, and are used only for this university project.

## References

Al-Hawari, F. and Barham, H., (2021). A machine learning based help desk system for IT service management. Journal of King Saud University Computer and Information Sciences [online], 33 (6), pp. 702-718. Available from: https://www.sciencedirect.com/science/article/pii/S1319157819300515

Jäntti, M., Shrestha, A. and Cater-Steel, A., (2012). Towards an improved IT service desk system and processes: A case study. International Journal on Advances in Systems and Measurements [online], 5 (3 and 4), pp. 203-215. Available from: https://www.thinkmind.org/index.php?view=article&articleid=sysmea_v5_n34_2012_10

OWASP Foundation, (2025). OWASP Application Security Verification Standard [online]. Available from: https://owasp.org/www-project-application-security-verification-standard/

Sandhu, R., Ferraiolo, D. and Kuhn, D., (2000). The NIST model for role based access control: Towards a unified standard [online]. In: Proceedings of the Fifth ACM Workshop on Role Based Access Control, 26-28 July 2000, Berlin, Germany. New York: ACM, pp. 47-63. Available from: https://www.nist.gov/publications/nist-model-role-based-access-control-towards-unified-standard

## Appendices

- A: System design (`docs/design.md`)
- B: Test cases and results (`docs/testing.md`, `docs/test-results.txt`)
- C: Source code and running instructions (`README.md`)
