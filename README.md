# SAT Practice Portal

A production-grade mock SAT portal. Students sign in, take a timed two-section exam (Reading & Writing + Math), and get a detailed score breakdown by section, skill domain, difficulty, and pacing.

**Live:** [insert URL after deploy]

---

## The Core Problem

A test portal has requirements most web apps don't. Five student needs drove every decision here:

| Need | What breaks if we miss it |
|---|---|
| Time is accurate and tamper-proof | Students game the timer or finish late |
| Answers are never lost | A WiFi hiccup costs real work and real anxiety |
| Submit feels instant | A spinner after clicking Submit destroys trust |
| Crashes are fully recoverable | A dead battery shouldn't mean starting over |
| Results are actionable | A single score tells students nothing about what to study |

---

## Stack

| Layer | Choice | Why |
|---|---|---|
| Framework | Next.js 16 App Router | Server + client in one repo, file-based routing |
| Language | TypeScript strict | Schema and type mismatches fail at compile time, not in prod |
| Database | PostgreSQL + Prisma 7 | Relational integrity; type-safe queries |
| Auth | Clerk | Full sign-in/up/JWT surface — nothing to build |
| Queue | BullMQ + Redis | Decouples submit latency from scoring complexity |
| Hosting | Railway | Persistent VMs — no cold starts during active tests |
| Errors | Sentry + Pino | Know when prod breaks before students report it |

**Why Railway over Vercel:** Vercel cold-starts idle functions at 200–800ms. Mid-test latency is disorienting in a timed exam. Railway keeps the server process always warm. It also hosts the BullMQ worker as a second persistent service — impossible on serverless.

---

## Key Decisions

### Answers are idempotent upserts
Every answer save is a `upsert` on `UNIQUE(sectionId, questionId)`. The UI updates optimistically; the request fires debounced in the background. Retries are safe — the second write hits the same row. Debouncing also prevents race conditions: A → B → C in quick succession becomes one request with the final answer.

### Submit is async — scoring happens in a worker
Synchronous scoring in the request handler adds 500ms–2s of spinner time. Instead:

```
Submit → mark section COMPLETED → enqueue job → return immediately → "Calculating…"
Worker → computeResults → write Result row
Client → polls /results every 2s → redirects when row appears
```

Submit latency is a DB write + Redis enqueue: consistently <100ms. The worker can be scaled and crash-isolated independently from the web server.

### Timers are server-authoritative with a server-side deadline
`Section.startedAt` is written by the server on "Begin." The client displays `(startedAt + timeLimitSeconds × 1000) - Date.now()` — a derived view, not a source of truth. It can't be manipulated via JS and survives refreshes.

On section start, a **BullMQ delayed job** is also enqueued to fire at the exact deadline. If a student closes their browser, the server auto-submits the section at time-up. `submitSectionInternal` is idempotent — a manual submit beforehand makes the delayed job a no-op.

### Crash recovery — DB is the only source of truth
No `localStorage`. On mount (or remount after a crash), the client fetches the session and derives UI phase from DB state:

```
section.status IN_PROGRESS → SECTION_ACTIVE
section.status COMPLETED   → SECTION_BREAK
session.status COMPLETED   → SUBMITTED
```

Students can close the tab, switch devices, or lose power and resume exactly where they left off.

### State machine prevents invalid UI states
The test page is a `useReducer` state machine with explicit typed transitions:

```
LOADING → INSTRUCTIONS → SECTION_ACTIVE → SECTION_BREAK → SECTION_ACTIVE → SUBMITTED
```

No scattered `setState` that could produce contradictions. Backwards navigation and double-submit aren't guarded against — they simply don't exist as valid actions.

### Per-question time tracking via `useRef`
The server can't observe how long a student viewed a question — only API calls are visible. The client accumulates time in a `useRef` on every navigation event and piggybacks it onto the next answer save. `useRef` over `useState` because time updates are frequent and should never trigger re-renders.

### Singleton infrastructure clients
`db`, `redis`, and `queue` are initialized once on `globalThis`. Without this, Next.js hot reloads would create a new `PrismaClient` on every file save — each opens a fresh Postgres connection pool. Postgres's default limit is 100 connections; you'd exhaust it within minutes locally.

### Clerk identity bridged to an internal User row
Clerk handles auth externally; our DB handles test data internally. On first API access, a one-time upsert bridges them:

```
Clerk JWT { clerkId, email } → db.user.upsert({ where: { clerkId } })
```

All sessions and responses link to our internal `User.id`. Email changes in Clerk sync automatically on next login via the upsert.

### Results are designed around "what do I study next?"
- **Scores** in the real 400–1600 / 200–800 format
- **"Where to Focus"** — bottom 3 skills by accuracy, surfaced automatically
- **Difficulty split** — Easy / Medium / Hard accuracy; reveals whether gaps are in fundamentals or advanced material
- **Pacing buckets** — Quick / Good / Slow with accuracy per bucket; shows if slow questions are at least being answered correctly
- **Skill breakdown** — every skill with an accuracy bar, mapped to prep material
- **Full answer review** — every question with correct answer + explanation, filterable by result or flag

---

## Project Structure

```
src/
├── app/
│   ├── page.tsx                   ← Dashboard / lobby
│   ├── test/[sessionId]/page.tsx  ← Test screen (useReducer state machine)
│   ├── test/[sessionId]/results/  ← Results page
│   └── api/sessions/              ← Thin routes: validate (Zod) → service → return
├── services/                      ← All business logic
├── workers/results.worker.ts      ← BullMQ worker (separate Railway service)
├── lib/                           ← Singleton clients: db, redis, logger, queue
└── content/questions.json         ← 49-question mock bank
```

---

## Scoring

```
sectionScore = clamp(round(200 + (correct / total) × 600), 200, 800)
totalScore   = rwScore + mathScore   // 400–1600
```

The real SAT uses Item Response Theory (IRT) weighted by question difficulty. A production version would swap this formula for an IRT lookup table keyed to each student's response pattern.

---

## Quick Start

```bash
npm install
cp .env.local.example .env.local   # fill in DATABASE_URL, REDIS_URL, Clerk keys

DATABASE_URL=postgresql://... npx prisma migrate dev --name init
DATABASE_URL=postgresql://... npx prisma db seed

npm run dev       # Next.js dev server
npm run worker    # BullMQ worker (separate terminal)
```

> Without `REDIS_URL`, results compute synchronously. Fine for local dev.

---

## Deployment (Railway)

Two services, one repo: **web** (`Dockerfile`) + **worker** (`Dockerfile.worker`), sharing the same Postgres and Redis addons.

```bash
npm install -g @railway/cli && railway login && railway link

railway variables set \
  NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY="..." CLERK_SECRET_KEY="..." \
  NEXT_PUBLIC_CLERK_SIGN_IN_URL="/sign-in" NEXT_PUBLIC_CLERK_SIGN_UP_URL="/sign-up" \
  NEXT_PUBLIC_CLERK_AFTER_SIGN_IN_URL="/" NEXT_PUBLIC_CLERK_AFTER_SIGN_UP_URL="/"

railway up
railway run npx prisma db seed   # once, after first deploy
```

The web service runs `prisma migrate deploy` before starting — schema is always current before any request hits a handler. The worker uses Railway's `ON_FAILURE` restart policy.

---

## What's Next

- **Adaptive difficulty** — route to harder/easier modules based on performance, mirroring the real digital SAT
- **IRT scoring** — difficulty-weighted scaled scores
- **Score history** — improvement tracking across multiple sessions
- **Teacher dashboard** — assign tests with a defined start window
- **Real question bank** — licensed or larger curated content
