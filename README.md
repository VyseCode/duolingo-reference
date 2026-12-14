# Lingua — Duolingo-inspired reference clone

**Lingua** is an independent, fictional-brand reference implementation of a Duolingo-style language-learning app, built for learning. It is **not affiliated with or endorsed by Duolingo**. All lessons, learners, and data are fictional; the owl-like mark is a simple geometric SVG drawn fresh for this project. The UI recreates Duolingo web's visual language (left nav, winding learning path, right leaderboard/quests panels, chunky 3D buttons, bright green `#58cc02` theme) without copying any assets.

## Features

**Auth & accounts**
- Register / login / logout with bcrypt (cost 12) + `jose` JWT in an httpOnly cookie; username, display name, avatar color
- `GET /api/auth/me` returns `{user:null}` (200) when unauthenticated — load-bearing for client boot

**Courses & learning path**
- 3 fictional courses (Spanish, French, German) with colored text flag badges (ES/FR/DE)
- Units → lessons path with locked / current / completed states, crown levels (1–5), sequential unlocking enforced server-side
- Course catalog with search (`q`, regex-escaped, clamped), switch active course

**Lesson engine (all server-graded — client XP is never trusted)**
- 5 exercise types: multiple-choice, fill-in-the-blank, matching pairs, translate (accent-insensitive), listening (simulated — transcript toggle, no audio files)
- Hearts: lose 1 per mistake in learn mode; timer-based refill (simulated, 1 per 10 min, capped at 5); 0 hearts blocks new lessons
- XP: +2 per correct answer, +5 completion bonus (+3 perfect bonus), practice mode pays reduced XP and raises crowns
- Streak: increments on first completion of the day; streak freezes auto-apply on gaps (simulated inventory)
- Gems: +5 per completed lesson, quest/shop currency
- Resume mid-lesson: attempts persist server-side; reloading resumes at the next exercise
- Results screen: XP earned, accuracy, mistakes, time, gems, streak, crown

**Social & economy**
- Weekly leaderboard (Mon-based week key) with 14 seeded fictional learners + you; Bronze/Silver/Gold leagues by weekly XP
- Daily quests (10/30/50 XP goals) with gem chest rewards; double-claim → 409
- Shop: full heart refill, streak freeze, 4 avatar outfits — all simulated with gems; insufficient funds → 400, re-buy → 409
- Profile stats (XP, streak, lessons, accuracy, gems, league) + edit display name / avatar color (locked colors rejected)
- Lifetime achievements: 9 badges (First Steps, Bookworm, Scholar, On Fire, Unstoppable, Century, Perfectionist, Crowned, Rich) evaluated server-side from authoritative counters, unlocked exactly once (+10 gems each), shown on the profile badge shelf with unlock dates
- Settings: daily goal (5/10/20/30/50 XP), sound-effects toggle (simulated), learning language

## Scalability notes

- **Modular monolith:** thin routes → services (business logic + authz) → repositories/models. Routes never import models; UI never touches the DB.
- **Stateless auth:** JWT in httpOnly cookie; no server-side session memory — the app tier scales horizontally.
- **Indexed, lean queries:** compound indexes match real queries (`{courseId, order}`, `{unitId, order}`, `{userId, lessonId}` unique, `{weeklyXp:-1}`); every query uses `.lean()` + projections + limits; batched hydration via `$in` + `Map` (≤5 queries/request).
- **Atomic counters:** XP/gems/hearts updated with `$inc`/`$set` in the completion transaction path — never read-modify-write for counters.
- **Clamped pagination:** `limit` clamped 1–100 server-side everywhere; search input regex-escaped, trimmed, length-capped.
- **Ownership hiding:** other users' attempts return 404, not 403 — existence never leaks.
- **Event seam:** services `publish()` domain events (`lesson.completed`, `quest.claimed`, `shop.purchase`) — currently a logged no-op; a realtime gateway drops in without touching services or routes.
- **Production swaps:** real payment/email adapters behind the same service interfaces, object storage for media, rate limiting on auth endpoints, Atlas/sharding by changing `lib/db.ts` only.

## Setup

Prerequisites: Node 20+ (developed on Node 24), local MongoDB on `127.0.0.1:27017`.

```bash
npm install
cp .env.example .env.local   # adjust JWT_SECRET
npm run seed                 # idempotent — safe to run twice
npm run dev                  # http://127.0.0.1:4004
# or: npm run build && npm start
```

## Environment

| Variable | Required | Example | Purpose |
|----------|----------|---------|---------|
| `MONGODB_URI` | Yes | `mongodb://127.0.0.1:27017/duolingo_ref` | Mongo connection string (own DB per clone) |
| `JWT_SECRET` | Yes (≥32 chars) | `dev-only-secret-change-me-before-deploying-32chars` | Signs session JWTs |
| `PORT` | No (default 4004) | `4004` | Assigned port for this clone |

## Demo accounts

| Email | Password | Role | Try first |
|-------|----------|------|-----------|
| `demo@lingua.test` | `Demo1234!` | Learner with partial progress (1 lesson done, crown 1, 64 XP, 3-day streak) | Continue the path — lesson 2 is current |
| `mia_explores@example.test` (+ 13 more seeded learners) | `Demo1234!` | Leaderboard rivals | Open Leaderboard to see weekly XP rankings |

Seed counts: **3 courses · 9 units · 36 lessons · 288 exercises · 15 users** (14 learners + demo).

## Checks

```bash
npm run lint        # ESLint (0 errors)
npm run typecheck   # tsc --noEmit (strict)
npm test            # 19 node:test unit tests (grading, streaks, schemas, pagination)
npm run build       # production build
npm run seed        # seed (idempotent)
npm run seed        # again — counts must be identical
npm start           # production server on port 4004
npm run smoke       # 70-assertion HTTP matrix (BASE_URL=http://127.0.0.1:4004)
```

## API

All responses use the envelope `{ ok: true, data, meta? }` / `{ error: { code, message, details? } }`. Errors map: 400 validation, 401 unauthenticated, 403 locked/forbidden, 404 not found or ownership-hidden, 409 conflict, 503 DB down.

| Method | Path | Auth | Summary |
|--------|------|------|---------|
| GET | `/api/health` | No | DB ping |
| POST | `/api/auth/register` | No | Create account, set cookie (201) |
| POST | `/api/auth/login` | No | Verify credentials, set cookie |
| POST | `/api/auth/logout` | Yes | Clear cookie |
| GET | `/api/auth/me` | Optional | Current user or `null` |
| GET | `/api/courses?q=&limit=` | Yes | Course catalog with unit/lesson counts |
| GET | `/api/path?courseId=` | Yes | Units → lessons with states + crowns |
| POST | `/api/lessons/:id/start` | Yes | Start/resume attempt (answers hidden) |
| GET | `/api/attempts/:id` | Yes (owner) | Attempt state (404 if not yours) |
| POST | `/api/attempts/:id/answer` | Yes (owner) | Grade one exercise server-side; XP/hearts/streak on completion |
| GET | `/api/leaderboard?limit=` | Yes | Weekly XP ranking + leagues |
| GET | `/api/quests` | Yes | Daily quests with progress |
| POST | `/api/quests/:id/claim` | Yes | Claim gem reward (409 if claimed) |
| GET | `/api/shop` | Yes | Shop items + balance |
| POST | `/api/shop/buy` | Yes | Buy item with gems (400 insufficient, 409 owned) |
| GET/PATCH | `/api/profile` | Yes | Stats; edit display name/avatar color (locked fields → 400) |
| GET | `/api/achievements` | Yes | Lifetime achievement defs with locked/unlocked state, progress, unlock dates |
| PATCH | `/api/settings` | Yes | Daily goal, sound toggle, active course |

## Simulation boundary

**Real:** auth (bcrypt + JWT), authorization (ownership hiding, lesson locking), grading, XP/streak/gems/hearts accounting, leaderboard/quest/shop state machines, persistence, resume.

**Simulated (labeled in UI):** listening audio (transcript toggle, no audio files), sound effects (persisted preference only), heart timer refill (10-minute simulated interval), streak-freeze gap protection, shop purchases (gems only, no real money), weekly league promotion. Seams: `lib/events.ts#publish` for realtime, service interfaces for payments/email.

## Known limitations

- Listening exercises have no audio — transcript toggle only (by design).
- Hearts refill on a simulated 10-minute timer checked on read; no background job.
- Leaderboard loads all users in memory (fine at reference scale; production would paginate by `weeklyXp` index).
- No push notifications, friends/follow graph, or social feed.
- Practice mode XP is reduced but crowns still advance — no spaced-repetition scheduling.
- Single-device sessions only (JWT cookie); no refresh-token rotation.
