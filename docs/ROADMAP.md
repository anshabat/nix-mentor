# Mentorship Roadmap

Mentorship: Andrii · Start: 2026-12-09 · Calls: Wednesdays 14:00, 60 min · Repo: `anshabat/nix-mentor`

This is a **map**, not a specification. It shows where the project is heading so each week's work fits together. Field-level data models, API details and implementation choices are yours to design week by week.

## 1. What we are building

A simplified project management system (Jira/Trello-like). Screens: [page design in Figma](https://www.figma.com/design/WgkCkjqLz5xsLqUyF2DWqs).

**Backend only.** The design is a reference for what the API must support — we don't build a frontend. Swagger at `/docs` is the client; real-time features are tested with curl / Postman.

- User registration and authentication
- Teams and projects; project membership
- Tasks: CRUD, assignment, statuses, priorities
- Comments, live over WebSockets
- Task history
- Notifications, live over Server-Sent Events (SSE)
- Bulk import of team members from CSV, processed in a worker thread

## 2. The 8-week plan

| Week | Starts | Topic | What you ship | Milestone |
|---|---|---|---|---|
| 1 | Dec 9 (until Jan 5) | Node.js + NestJS fundamentals | Repo, module structure, `GET /health`, Swagger, Postgres in Docker Compose | |
| 2 | Jan 6 | PostgreSQL + data modeling | Schema, migrations, CRUD for projects and tasks | |
| 3 | Jan 13 | Authentication + authorization | Register/login, JWT + refresh, guards, access by project membership | **Core MVP** |
| 4 | Jan 20 | Task workflow + testing + CI | Assignment, statuses, priorities, comments; Jest unit + e2e; GitHub Actions | **Full MVP** |
| 5 | Jan 27 | RabbitMQ + event-driven + SSE | `task.assigned` event, Notification Worker, notifications API, retry/DLQ, live notifications over SSE | |
| 6 | Feb 3 | MongoDB + NoSQL + WebSockets | Task history as a second event consumer (if justified — ADR); live comments over WebSockets | |
| 7 | Feb 10 | Redis + performance + worker threads | One justified cache, rate limiting on login, a query optimized with EXPLAIN, CSV member import in a worker thread | |
| 8 | Feb 17 | Docker, deployment, production readiness | Dockerized API + worker, test deployment, logging, architecture review, retro | |

Why this order: a working MVP early (week 4), tests and CI from week 4 so every later PR is protected, and RabbitMQ before MongoDB so the history log can reuse the same events instead of being bolted on.

## 3. Target architecture (week 8)

Modular monolith + one separate worker. PostgreSQL is the main database; every other technology has one specific job.

```mermaid
flowchart LR
    client[Client: Swagger UI, curl, Postman]

    subgraph api[API — NestJS modular monolith]
        auth[Auth]
        users[Users]
        teams[Teams]
        projects[Projects]
        tasks[Tasks]
        comments[Comments]
        notifapi[Notifications API]
        history[History API]
        sse[SSE stream]
        ws[Comments gateway — WebSocket]
        imp[Member import → worker thread]
    end

    pg[(PostgreSQL<br/>main data)]
    redis[(Redis<br/>cache, rate limit)]
    mq{{RabbitMQ}}
    worker[Notification Worker]
    mongo[(MongoDB<br/>task history)]

    client -- REST --> api
    sse -. push notifications .-> client
    client <-. live comments .-> ws
    api --> pg
    api <--> redis
    tasks -- task events --> mq
    mq --> worker
    worker --> pg
    worker -. new notification .-> sse
    mq -- history consumer --> mongo
    history --> mongo
```

**Module rule:** a module uses another module only through its exported service, never through its repository or tables. Side effects that the user doesn't need to wait for (notifications, history) go through events.

## 4. How it grows

| Week | Added to the system |
|---|---|
| 1 | NestJS app, empty feature modules, health endpoint, Swagger, Postgres container |
| 2 | Entities, migrations, CRUD |
| 3 | Auth module, guards, membership checks on every project/task endpoint |
| 4 | Task workflow rules, comments, tests, CI pipeline |
| 5 | RabbitMQ container, event publishing, Notification Worker process, notifications table + API, SSE stream |
| 6 | MongoDB container (if justified), history consumer, history endpoint, WebSocket gateway for comments |
| 7 | Redis container, cache + invalidation, rate limiting, indexes, member import in a worker thread |
| 8 | Dockerfiles for API + worker, full Compose stack, deployment pipeline, logging |

## 5. Domain sketch

Entities and relationships only — fields, types, constraints and indexes are your week 2 design.

```mermaid
erDiagram
    USER ||--o{ TEAM_MEMBER : "belongs to"
    TEAM ||--o{ TEAM_MEMBER : has
    TEAM ||--o{ PROJECT : owns
    USER ||--o{ PROJECT_MEMBER : "works in"
    PROJECT ||--o{ PROJECT_MEMBER : has
    PROJECT ||--o{ TASK : contains
    USER ||--o{ TASK : "is assigned"
    TASK ||--o{ COMMENT : has
    USER ||--o{ COMMENT : writes
    USER ||--o{ NOTIFICATION : receives
```

Task history lives outside this diagram on purpose: where it is stored is a week 6 decision.

## 6. One flow, two versions

"Assign a task" is the thread that runs through the whole project.

```mermaid
sequenceDiagram
    actor U as User
    participant API as Tasks module
    participant DB as PostgreSQL
    participant MQ as RabbitMQ
    participant W as Notification Worker

    Note over U,DB: Week 4 — synchronous
    U->>API: PATCH /tasks/:id (assignee)
    API->>DB: check membership, update task
    API-->>U: 200 OK

    Note over API,W: Week 5 — plus an event
    API->>MQ: publish task.assigned
    MQ->>W: deliver
    W->>DB: insert notification
    W-->>MQ: ack
```

## 7. Decisions that are yours

You'll make these in the week they come up. Write the reasoning down (PR description, Solution Design in `docs/design/` or ADR in `docs/adr/` — templates are there):

1. TypeORM or Prisma? (week 2)
2. Do users get access to a project through the team, through direct project membership, or both? (week 2–3)
3. Which status transitions are allowed, and who may make them? (week 4)
4. IDs: serial integers or UUIDs? (week 2)
5. Delete or soft-delete tasks and projects? (week 2)
6. Where does the worker's code live: a second NestJS app in the same repo, or a separate package? (week 5)
7. Is MongoDB actually better than a Postgres table for history? (week 6)
8. How is the SSE stream authenticated, and how does a notification stored by the worker reach the API instance holding the connection? (week 5)
9. Socket.IO or plain `ws`? Do comments go in through the socket, REST, or both? (week 6)
10. Worker thread or a queue job for the import — and what if the API restarts mid-import? (week 7)

## 8. How we work

- **One PR per feature**, from a feature branch into `main`. Small PRs are easier to review — open them as soon as a feature is ready, don't wait for the call.
- **Weekly call:** every Wednesday 14:00, 60 min. Next call 2026-12-16 (still week 1). No calls Dec 23 and Dec 30 — I'm on vacation until the end of the year; keep opening PRs, reviews may be slower. Week 2 starts with the call on 2027-01-06.
- **PR description** follows `.github/pull_request_template.md`: description, implementation details, test results, design link.
- **Solution Design** for medium/complex features: yes, short — one page from `docs/design/_template.md`, added with the PR (in `docs/design/`). Small features: the PR description is enough.
- **Review:** I review PRs asynchronously, in my free time, as comments on GitHub; on the call we discuss the open points and what's next.
- **Questions between sessions:** Google Meet (work account) for quick "I'm stuck" questions; GitHub (PR comments, issues) for anything about code or decisions, so it stays next to the code.

## 9. Week by week

Open one PR per feature as soon as it is ready. Deliverables are the checklist for the week; the start date is when we kick the week off on the call.

### Week 1 — Node.js and NestJS Fundamentals

Starts: Wed Dec 9, 2026

#### Goal
A running NestJS skeleton of the pet project with a clear modular structure, API docs and a local Postgres.

#### Learning Objectives
- Can explain the Node.js event loop and why blocking it hurts every request.
- Can explain async/await, promises and non-blocking I/O with a concrete example.
- Can explain NestJS modules, controllers, providers and dependency injection, and why DI helps testing.
- Can design REST endpoints with correct resources, verbs and status codes.
- Can explain layered architecture (controller → service → repository) and a modular monolith.

#### Key Concepts
- Node.js runtime and Event Loop
- Asynchronous programming and non-blocking I/O
- NestJS modules, controllers, providers and dependency injection
- REST API design
- Layered architecture; modular monolith
- Docker Compose basics for a local Postgres
- Swagger / OpenAPI

#### Practical Tasks
- Scope: backend only. The page design is a reference for what the API must support; there is no frontend. Swagger at `/docs` is the client; real-time features (weeks 5–6) are tested with curl / Postman.
- Screens: whole [page design](https://www.figma.com/design/WgkCkjqLz5xsLqUyF2DWqs) — the target product.
- Go through the [page design](https://www.figma.com/design/WgkCkjqLz5xsLqUyF2DWqs) and write down, per screen, what the backend must provide (input for the week 2 data model).
- Create the GitHub repository with `main` and a feature-branch workflow; add the PR template.
- Generate the NestJS app with TypeScript strict mode, ESLint and Prettier.
- Lay out feature modules (users, projects, tasks) with an empty controller/service each.
- Add `GET /health` returning service status.
- Add Swagger at `/docs`.
- Add `docker-compose.yml` with Postgres and connect the app via environment variables.

#### Deliverables
- [ ] Repository initialized with PR template
- [ ] Basic NestJS application
- [ ] Initial project structure (modular monolith)
- [ ] Health endpoint
- [ ] Swagger UI
- [ ] `docker-compose.yml` with Postgres

#### Design doc
Design doc: none — short README section describing the module structure.

### Week 2 — PostgreSQL and Data Modeling

Starts: Wed Jan 6, 2027

#### Goal
A normalized relational schema for the core domain with migrations and working CRUD for projects and tasks.

#### Learning Objectives
- Can design tables, keys and relationships (1:N, N:M) and explain normalization.
- Can write JOIN queries and explain when an index helps and what it costs.
- Can explain transactions and when they are required.
- Can explain the ORM trade-offs and why schema changes go through migrations.

#### Key Concepts
- Relational database design
- Tables, relationships and normalization
- JOINs, indexes and transactions
- ORM and migrations (TypeORM or Prisma)
- Entity relationships

#### Practical Tasks
- Screens: [Board](https://www.figma.com/design/WgkCkjqLz5xsLqUyF2DWqs?node-id=5-5), [Task detail](https://www.figma.com/design/WgkCkjqLz5xsLqUyF2DWqs?node-id=6-135), [Members](https://www.figma.com/design/WgkCkjqLz5xsLqUyF2DWqs?node-id=6-238).
- [Board](https://www.figma.com/design/WgkCkjqLz5xsLqUyF2DWqs?node-id=5-5): list projects of a team (sidebar), create a project (+ New project).
- [Board](https://www.figma.com/design/WgkCkjqLz5xsLqUyF2DWqs?node-id=5-5): list tasks of a project filtered by status / assignee / priority; create a task (+ New task).
- [Task detail](https://www.figma.com/design/WgkCkjqLz5xsLqUyF2DWqs?node-id=6-135): read, update (title, description) and delete a task.
- [Members](https://www.figma.com/design/WgkCkjqLz5xsLqUyF2DWqs?node-id=6-238): teams, project membership and roles in the schema (no access checks yet).
- Choose TypeORM or Prisma and record the reason.
- Draw the ERD: users, teams, projects, project memberships, tasks.
- Create entities and the first migrations; no `synchronize: true`.
- Implement CRUD endpoints for projects and tasks with DTO validation.
- Add pagination to task listing.

#### Deliverables
- [ ] ERD
- [ ] Database schema: users, teams, projects, project memberships, tasks
- [ ] Entities and migrations
- [ ] CRUD endpoints for projects
- [ ] CRUD endpoints for tasks

#### Design doc
Design doc: ERD.

### Week 3 — Authentication and Authorization

Starts: Wed Jan 13, 2027

#### Goal
Only authenticated users can work with projects and tasks, and only within projects they belong to — the core MVP.

#### Learning Objectives
- Can explain authentication vs authorization.
- Can explain how JWT access and refresh tokens work and their security trade-offs.
- Can implement NestJS guards and explain how they differ from middleware.
- Can model roles and permissions (RBAC) for project membership.
- Can validate input and name the most common API security mistakes.

#### Key Concepts
- Authentication vs Authorization
- JWT and refresh tokens
- Guards and middleware
- RBAC and permissions
- Input validation and security (password hashing, OWASP basics)

#### Practical Tasks
- Screens: [Sign in / Register](https://www.figma.com/design/WgkCkjqLz5xsLqUyF2DWqs?node-id=6-361), [Members](https://www.figma.com/design/WgkCkjqLz5xsLqUyF2DWqs?node-id=6-238), [Board](https://www.figma.com/design/WgkCkjqLz5xsLqUyF2DWqs?node-id=5-5).
- [Sign in / Register](https://www.figma.com/design/WgkCkjqLz5xsLqUyF2DWqs?node-id=6-361): register, log in, refresh, log out.
- [Members](https://www.figma.com/design/WgkCkjqLz5xsLqUyF2DWqs?node-id=6-238): add / remove a member, change role — owners only.
- [Board](https://www.figma.com/design/WgkCkjqLz5xsLqUyF2DWqs?node-id=5-5): the sidebar shows only projects the user is a member of; non-members get 403/404 on project and task endpoints.
- Registration with hashed passwords; login returning access and refresh tokens.
- Refresh-token endpoint and logout.
- Global auth guard with a public-route decorator.
- Project membership roles (owner, member) and a guard that checks access to a project.
- Restrict project and task endpoints to members.

#### Deliverables
- [ ] Registration and login
- [ ] Protected endpoints
- [ ] Project access control by membership
- [ ] Creating projects and tasks as an authenticated user

#### Design doc
Design doc: Solution Design + sequence diagram for login and token refresh.

### Week 4 — Task Workflow, Testing and CI

Starts: Wed Jan 20, 2027

#### Goal
The full MVP: tasks can be assigned, moved through statuses and discussed, covered by tests that run on every PR.

#### Learning Objectives
- Can keep domain rules (allowed status transitions, who can assign) in services, not controllers.
- Can explain the difference between unit, integration and E2E tests and choose the right one.
- Can write Jest tests with mocks and explain what should not be mocked.
- Can set up a GitHub Actions pipeline that runs tests and build on every PR.

#### Key Concepts
- Domain logic in services
- Unit, integration and E2E testing
- Jest and mocking
- GitHub Actions and CI pipelines

#### Practical Tasks
- Screens: [Board](https://www.figma.com/design/WgkCkjqLz5xsLqUyF2DWqs?node-id=5-5), [Task detail](https://www.figma.com/design/WgkCkjqLz5xsLqUyF2DWqs?node-id=6-135).
- [Board](https://www.figma.com/design/WgkCkjqLz5xsLqUyF2DWqs?node-id=5-5): move a task between columns = status change, only allowed transitions.
- [Task detail](https://www.figma.com/design/WgkCkjqLz5xsLqUyF2DWqs?node-id=6-135): assignee (project members only), priority, comments list and add; comment count on Board cards.
- Task assignment to a project member.
- Statuses with allowed transitions; priorities.
- Comments on tasks.
- Unit tests for the status-transition and assignment rules.
- E2E tests for the main flow against a test database.
- GitHub Actions workflow: install, lint, test, build on every PR.

#### Deliverables
- [ ] Task assignment
- [ ] Statuses and priorities
- [ ] Comments
- [ ] Tests for key business scenarios
- [ ] GitHub Actions running tests and build on every PR

#### Design doc
Design doc: Solution Design + test plan.

### Week 5 — RabbitMQ and Event-Driven Architecture

Starts: Wed Jan 27, 2027

#### Goal
Assigning a task publishes an event that a separate Notification Worker processes reliably, and the user receives the notification live over Server-Sent Events.

#### Learning Objectives
- Can explain when asynchronous communication is better than a synchronous call.
- Can explain exchanges, queues, bindings and acknowledgements.
- Can design retries with a Dead Letter Queue and make a consumer idempotent.
- Can define and version an event contract.
- Can explain the dual-write problem and how the Transactional Outbox solves it.
- Can compare polling, SSE and WebSockets and explain when one-way server push is enough.

#### Key Concepts
- Synchronous vs asynchronous communication
- Exchanges, queues and bindings
- Acknowledgements
- Retry and Dead Letter Queue
- Idempotency
- Event contracts
- Transactional Outbox (advanced)
- Server-Sent Events (SSE), NestJS `@Sse()`

#### Practical Tasks
- Screens: [Notifications](https://www.figma.com/design/WgkCkjqLz5xsLqUyF2DWqs?node-id=6-386), bell badge on every page.
- [Notifications](https://www.figma.com/design/WgkCkjqLz5xsLqUyF2DWqs?node-id=6-386): "assigned you", "commented on", "added you to project" notifications; list, mark one / all as read, unread count for the badge.
- Add RabbitMQ to Docker Compose.
- Publish `task.assigned` with a documented contract.
- Notification Worker as a separate process consuming the event.
- Persist notifications and expose `GET /notifications` and mark-as-read.
- Retry with DLQ; make the consumer idempotent.
- Live notifications over SSE: an authenticated stream (e.g. `GET /notifications/stream`) that pushes each new notification and the unread count to the connected user.
- The worker runs in another process: decide how a stored notification reaches the API instance that holds the user's SSE connection.
- `EventSource` can't send an `Authorization` header: choose and justify how the stream is authenticated.
- Test with `curl -N` (or Postman); no frontend.

#### Deliverables
- [ ] Task assignment event
- [ ] Notification Worker processing the event
- [ ] Notification persistence and API
- [ ] Retry and Dead Letter Queue
- [ ] Live notifications over SSE

#### Design doc
Design doc: Solution Design + sequence diagram (event → worker → SSE) + event contract; ADR on the Transactional Outbox.

### Week 6 — MongoDB, NoSQL and WebSockets

Starts: Wed Feb 3, 2027

#### Goal
Task history built as a second consumer of task events, with a reasoned choice of database, and live comments on a task over WebSockets.

#### Learning Objectives
- Can compare SQL and NoSQL for a specific use case, not in general.
- Can model documents and choose between embedding and referencing.
- Can argue, in an ADR, whether MongoDB is justified for the audit log.
- Can explain the WebSocket handshake and connection lifecycle and why comments need two-way communication while notifications don't.
- Can authenticate a socket connection and scope broadcasts with rooms.

#### Key Concepts
- SQL vs NoSQL
- Document data modeling
- Embedding vs referencing
- Choosing the right database for a use case
- WebSockets and NestJS gateways (Socket.IO or `ws`)
- Rooms, authentication on connect, reconnects

#### Practical Tasks
- Screens: [Task detail](https://www.figma.com/design/WgkCkjqLz5xsLqUyF2DWqs?node-id=6-135) → History section.
- [Task detail](https://www.figma.com/design/WgkCkjqLz5xsLqUyF2DWqs?node-id=6-135): history entries — status, priority and assignee changes, task created — newest first.
- Write the ADR first: Postgres table vs MongoDB collection for task history.
- If justified, add MongoDB to Docker Compose.
- Consume task events and store history entries.
- Expose `GET /tasks/:id/history`.
- [Task detail](https://www.figma.com/design/WgkCkjqLz5xsLqUyF2DWqs?node-id=6-135) → Comments: live comments over WebSockets. A gateway where a client joins a room per task (project members only); every new comment is broadcast to everyone viewing that task.
- The comment is still saved through the same service as the REST endpoint — one write path, two ways to deliver.
- Test with two clients (Postman WebSocket tab or a small script); no frontend.

#### Deliverables
- [ ] ADR: database choice for task history
- [ ] Task history / audit log as a consumer of task events (if justified)
- [ ] Written comparison of the relational and document approaches
- [ ] WebSocket gateway: live comments per task, members only
- [ ] Short note: SSE (notifications) vs WebSocket (comments) — why each fits its feature

#### Design doc
Design doc: ADR "why MongoDB here (or not)".

### Week 7 — Redis, Performance and Worker Threads

Starts: Wed Feb 10, 2027

#### Goal
Measured performance improvements: one justified cache, rate limiting, at least one optimized query, and a CPU-heavy member import that doesn't block the event loop.

#### Learning Objectives
- Can explain Redis data structures and when caching is worth its complexity.
- Can choose a TTL and an invalidation strategy and explain their failure modes.
- Can implement rate limiting and explain the algorithm used.
- Can read an EXPLAIN plan and fix an N+1 query.
- Can tell CPU-bound from I/O-bound work and move CPU-heavy work off the event loop with `worker_threads`.
- Can compare a worker thread with a queue job (RabbitMQ) and a child process.

#### Key Concepts
- Redis fundamentals
- Caching and TTL
- Cache invalidation
- Rate limiting
- Database optimization: indexes, EXPLAIN, N+1
- Event loop blocking; `worker_threads` and thread pools
- Long-running jobs: 202 Accepted + job status

#### Practical Tasks
- Screens: [Board](https://www.figma.com/design/WgkCkjqLz5xsLqUyF2DWqs?node-id=5-5), [Sign in / Register](https://www.figma.com/design/WgkCkjqLz5xsLqUyF2DWqs?node-id=6-361), bell badge.
- Pick the cache candidate from the screens: the [Board](https://www.figma.com/design/WgkCkjqLz5xsLqUyF2DWqs?node-id=5-5) task list or the unread badge count — measure first.
- [Sign in / Register](https://www.figma.com/design/WgkCkjqLz5xsLqUyF2DWqs?node-id=6-361): rate-limit log-in attempts.
- [Board](https://www.figma.com/design/WgkCkjqLz5xsLqUyF2DWqs?node-id=5-5): EXPLAIN the filtered task-list query, add the right index.
- Add Redis to Docker Compose.
- Pick one read-heavy endpoint, measure it, cache it, measure again.
- Invalidate the cache on writes (or via events).
- Rate-limit the login endpoint.
- Find one slow or N+1 query, compare EXPLAIN before and after.
- [Members](https://www.figma.com/design/WgkCkjqLz5xsLqUyF2DWqs?node-id=6-238): import team members from a CSV file (e.g. `POST /teams/:id/members/import`, multipart). Parsing and validating thousands of rows (email format, duplicates, existing users) runs in a worker thread, not on the main thread.
- Return `202` with an import id; `GET /imports/:id` shows progress and per-row errors.
- Prove it: measure `GET /health` latency during a large import with and without the worker thread.

#### Deliverables
- [ ] ADR for the caching use case
- [ ] One justified caching use case with invalidation
- [ ] Rate limiting on login
- [ ] One query optimized with before/after EXPLAIN
- [ ] CSV import of team members in a worker thread, with before/after event-loop measurement

#### Design doc
Design doc: ADR for the cache; Solution Design for the import (worker thread vs queue job).

### Week 8 — Docker, Deployment and Production Readiness

Starts: Wed Feb 17, 2027

#### Goal
The system runs in containers, is deployed to a test environment and has an honest review of what is production-ready and what is not.

#### Learning Objectives
- Can write a multi-stage Dockerfile and explain image size and security choices.
- Can manage configuration and secrets per environment.
- Can deploy the app and the worker and verify them.
- Can add structured logging and health checks and explain what to monitor.
- Can lead an architecture review: trade-offs, technical debt, next steps.

#### Key Concepts
- Docker images and multi-stage builds
- Environment variables and secrets
- Deployment
- Logging and monitoring
- Security review
- Reliability and scalability
- Architecture trade-offs

#### Practical Tasks
- Screens: all of the [page design](https://www.figma.com/design/WgkCkjqLz5xsLqUyF2DWqs).
- Walk every screen's backend needs against the test deployment (Swagger) as the final acceptance check, including the SSE and WebSocket flows.
- Check SSE and WebSockets through the deployed proxy / load balancer (timeouts, upgrade headers, sticky sessions or a shared adapter).
- Dockerfiles for the API and the Notification Worker.
- Full local environment in Docker Compose (app, worker, Postgres, RabbitMQ, MongoDB, Redis).
- Deploy to a test environment from GitHub Actions.
- Structured logging with request IDs.
- Prepare the final architecture review document.

#### Deliverables
- [ ] Dockerized app and worker
- [ ] Full local environment in Docker Compose
- [ ] Test deployment
- [ ] Final architecture review
- [ ] Identified technical debt
- [ ] Improvement recommendations
- [ ] Mentorship retrospective

#### Design doc
Design doc: final architecture review document.
