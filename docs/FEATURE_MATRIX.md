# Lingua — Feature Matrix

Fictional brand **Lingua** (geometric owl-like SVG mark, drawn fresh). Inspired by Duolingo web; not affiliated. All content fictional.

| # | Feature | Actor | Workflow steps | Data/API | UI surface | Edge cases | Tier |
|---|---------|-------|----------------|----------|------------|------------|------|
| 1 | Register | Guest | Form → validate → bcrypt hash → JWT cookie → redirect to path | POST /api/auth/register | /login (register tab) | dup email/username 409, weak pw 400, unknown field 400 | 0 |
| 2 | Login | Guest | Form → verify bcrypt → JWT cookie | POST /api/auth/login | /login | wrong pw 401, unknown email 401 (no leak) | 0 |
| 3 | Logout | User | Clear cookie | POST /api/auth/logout | Nav menu | idempotent | 0 |
| 4 | Session /me | Any | Cookie → user or null (200) | GET /api/auth/me | App boot gate | tampered token → null | 0 |
| 5 | Course catalog | User | List courses, pick active | GET /api/courses | /courses | unauth 401 | 0 |
| 6 | Learning path | User | Units → lessons with locked/current/completed/crown | GET /api/path?courseId= | / (home) | locked lesson start 403 | 0 |
| 7 | Start lesson | User | Create attempt, return exercises (answers hidden) | POST /api/lessons/:id/start | Lesson player | hearts 0 → 403, already completed → practice mode | 0 |
| 8 | Answer exercise (MC) | User | Submit choice → server grades → XP/hearts | POST /api/attempts/:id/answer | Lesson player | wrong answer loses heart, correct +XP | 0 |
| 9 | Fill-in-blank | User | Pick word chips → server grades | same answer endpoint | Lesson player | case-insensitive trim | 0 |
| 10 | Matching pairs | User | Tap pairs → server grades set | same answer endpoint | Lesson player | partial credit none, all-or-nothing | 1 |
| 11 | Translate | User | Type translation → normalized compare | same answer endpoint | Lesson player | accent-insensitive normalize | 1 |
| 12 | Listening (simulated) | User | Play button (simulated) → transcript toggle → answer MC | same answer endpoint | Lesson player | no audio files; labeled simulated | 1 |
| 13 | Hearts | User | Lose on mistake; refill in shop or timer-sim | User.hearts, POST /api/shop/buy | Top bar hearts | 0 hearts blocks new lesson | 0 |
| 14 | XP award | System | +XP per correct, bonus on completion (server-side only) | Attempt completion service | Results screen, top bar | client XP never trusted | 0 |
| 15 | Streak | System | First completion of day increments; freeze protects gap | User.streak, lastLessonDate | Top bar flame, profile | same-day repeat no double count | 0 |
| 16 | Gems | System | Earn on lesson/quest; spend in shop | User.gems | Top bar gem | insufficient → 400 | 1 |
| 17 | Lesson results | User | XP earned, accuracy, time, mistakes | GET attempt result | Results screen | — | 0 |
| 18 | Resume mid-lesson | User | Attempt persists; reload resumes at next exercise | GET /api/attempts/:id | Lesson player | abandoned attempt resumable | 1 |
| 19 | Crown levels | User | Repeat completed lesson → crown 1..5 simulated | LessonProgress.crownLevel | Path node badge | practice XP reduced | 2 |
| 20 | Leaderboard | User | Weekly XP ranking incl. seeded learners + self | GET /api/leaderboard | Right panel + /leaderboard | self highlighted | 1 |
| 21 | Leagues | User | Bronze/Silver/Gold by weekly XP band | computed in leaderboard service | Leaderboard page | — | 2 |
| 22 | Daily quests | User | XP goals (10/30/50), claim chest reward | GET /api/quests, POST /api/quests/:id/claim | Right panel + /quests | claim twice 409 | 1 |
| 23 | Shop | User | Buy heart refill, streak freeze, outfit (avatar color) | GET /api/shop, POST /api/shop/buy | /shop | insufficient gems 400, owned outfit 409 | 1 |
| 24 | Profile stats | User | XP, streak, lessons, accuracy, gems, hearts | GET /api/profile | /profile | — | 1 |
| 25 | Edit profile | User | Display name, avatar color (locked fields 400) | PATCH /api/profile | /profile, /settings | empty PATCH 400, unknown field 400 | 1 |
| 26 | Settings | User | Daily goal, sound toggle (simulated), learning language | PATCH /api/settings | /settings | invalid goal 400 | 1 |
| 27 | Switch course | User | Change active course, path recomputes | PATCH /api/settings {courseId} | /courses, nav | unknown course 404 | 1 |
| 28 | Health check | Any | DB ping | GET /api/health | — | 503 when DB down | 0 |
| 29 | Error envelope | Any | {error:{code,message,details?}} everywhere | lib/errors.ts | Toasts/forms | no stack leak | 0 |
| 30 | Seeded world | System | 3 courses × units × lessons × exercises; 14 learners; demo user | scripts/seed.ts (seedKey upsert) | All screens | seed twice = no-op | 0 |
| 31 | Demo account | User | demo@lingua.test / Demo1234! with partial progress | seed | /login hint | — | 0 |
| 32 | Landing page | Guest | Brand hero, course cards, CTA to login | GET /api/courses (public subset) | / (guest) | — | 1 |
| 33 | Lesson lock rules | System | Sequential unlock within course | path service | Path nodes | skip-ahead blocked | 0 |
| 34 | Practice completed lesson | User | Re-run completed lesson for reduced XP + crown | start with mode=practice | Path node menu | — | 2 |
| 35 | Accuracy tracking | System | correct/total across attempts | User.stats | Profile | — | 1 |
| 36 | Weekly XP | System | XP earned this week (Mon-based) | User.weeklyXp + weekKey | Leaderboard | week rollover resets | 1 |
| 37 | Avatar colors | User | Pick color; outfits unlock more | User.avatarColor, ownedOutfits | Profile/shop | locked color 400 | 2 |
| 38 | Sound toggle | User | Persist preference (simulated playback) | User.settings.sound | Settings | — | 3 |
| 39 | Daily goal | User | 5/10/20/30 XP goal drives quest progress | User.settings.dailyGoal | Settings, quests | — | 2 |
| 40 | Streak freeze inventory | User | Count of freezes; auto-applied on gap (simulated) | User.streakFreezes | Shop, profile | — | 2 |
| 41 | Search courses | User | q filter on catalog | GET /api/courses?q= | /courses | escaped regex, min 2 chars | 2 |
| 42 | Pagination clamp | System | limit clamp 1..100 everywhere | lib/pagination.ts | Lists | limit=9999 → 100 | 2 |
| 43 | Ownership hiding | System | Other users' attempts → 404 | attempt service | — | cross-user attempt id 404 | 0 |
| 44 | Unit headers | User | Unit banner with guidebook text (simulated) | Unit.guideText | Path | — | 2 |
| 45 | Progress bar in lesson | User | Segmented bar advances per exercise | client from attempt state | Lesson player | — | 1 |
| 46 | Hearts timer refill (sim) | System | +1 heart per simulated interval check on read | hearts service | Top bar | capped at 5 | 3 |
| 47 | Toasts | User | Success/error feedback | components/ui Toast | Global | aria-live | 3 |
| 48 | Responsive layout | User | ≥1024 full 3-col; <1024 stacked; mobile bottom nav | CSS | All | no h-scroll | 2 |
| 49 | Keyboard/a11y | User | Focus rings, aria-labels, Escape closes menus | components | All | — | 3 |
| 50 | Unit tests | Dev | Zod schemas, grading, streak/XP math, pagination | tests/*.test.ts | — | — | 0 |
| 51 | HTTP smoke | Dev | Full curl flow register→lesson→leaderboard→shop | scripts/smoke.mjs | — | exit non-zero on fail | 0 |
| 52 | Seed idempotence | Dev | seed ×2 identical counts | scripts/seed.ts | — | — | 0 |
| 53 | Lifetime achievements | User | Milestones (lessons/streak/XP/perfect/crown/gems) unlock once server-side from authoritative counters; +10 gems each | GET /api/achievements, UserAchievement | Profile badge shelf + results celebration | double-eval cannot double-award (unique index); backfilled on read/seed | 1 |
