const BASE = process.env.BASE_URL || "http://127.0.0.1:4004";
let cookie = "";
let passed = 0;

function assert(cond, label, extra = "") {
  if (!cond) {
    console.error(`FAIL: ${label} ${extra}`);
    process.exit(1);
  }
  passed += 1;
  console.log(`ok ${passed} - ${label}`);
}

async function req(method, path, body, useCookie = true) {
  const headers = { "Content-Type": "application/json" };
  if (useCookie && cookie) headers.Cookie = cookie;
  const res = await fetch(`${BASE}${path}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
    redirect: "manual",
  });
  const setCookie = res.headers.get("set-cookie");
  if (setCookie) {
    const m = setCookie.match(/lingua_token=[^;]+/);
    if (m) cookie = m[0];
  }
  const text = await res.text();
  let json = null;
  try { json = JSON.parse(text); } catch { /* html */ }
  return { status: res.status, json, text, headers: res.headers };
}

function noLeak(text, label) {
  assert(!/passwordHash|JWT_SECRET|MONGODB_URI|at Object\.|node_modules/.test(text), `${label}: no leakage`);
}

async function main() {
  // health
  let r = await req("GET", "/api/health", undefined, false);
  assert(r.status === 200 && r.json?.data?.status === "ok", "health 200");

  // unauthenticated me -> 200 null (load-bearing)
  cookie = "";
  r = await req("GET", "/api/auth/me", undefined, false);
  assert(r.status === 200 && r.json?.data?.user === null, "me unauthenticated returns null user");

  // unauthenticated courses -> 401
  r = await req("GET", "/api/courses", undefined, false);
  assert(r.status === 401, "courses unauthenticated 401");

  // register fresh user
  const suffix = Date.now().toString(36);
  const email = `smoke_${suffix}@example.test`;
  r = await req("POST", "/api/auth/register", { email, username: `smoke_${suffix}`, displayName: "Smoke Tester", password: "Demo1234!", avatarColor: "#58cc02" }, false);
  assert(r.status === 201, "register 201", `got ${r.status} ${r.text.slice(0, 200)}`);
  assert(cookie.startsWith("lingua_token="), "register sets httpOnly cookie");
  assert(r.json?.data?.user?.hearts === 5, "new user has 5 hearts");
  assert(r.json?.data?.user?.gems === 100, "new user has 100 gems");
  noLeak(r.text, "register");

  // duplicate register -> 409
  r = await req("POST", "/api/auth/register", { email, username: `smoke_${suffix}`, displayName: "Dup", password: "Demo1234!" }, false);
  assert(r.status === 409, "duplicate register 409", `got ${r.status}`);

  // weak password -> 400
  r = await req("POST", "/api/auth/register", { email: `w_${suffix}@example.test`, username: `weak_${suffix}`, displayName: "Weak", password: "short" }, false);
  assert(r.status === 400, "weak password 400");

  // unknown field -> 400 (strict)
  r = await req("POST", "/api/auth/register", { email: `x_${suffix}@example.test`, username: `x_${suffix}`, displayName: "X", password: "Demo1234!", xp: 9999 }, false);
  assert(r.status === 400, "register unknown field 400");

  // wrong password -> 401
  r = await req("POST", "/api/auth/login", { email, password: "WrongPass1!" }, false);
  assert(r.status === 401, "wrong password 401");

  // login correct
  r = await req("POST", "/api/auth/login", { email, password: "Demo1234!" }, false);
  assert(r.status === 200 && r.json?.data?.user?.email === email, "login 200");

  // me authenticated
  r = await req("GET", "/api/auth/me");
  assert(r.status === 200 && r.json?.data?.user?.email === email, "me authenticated");
  const userId = r.json.data.user.id;

  // courses list
  r = await req("GET", "/api/courses");
  assert(r.status === 200 && r.json.data.courses.length >= 3, "courses >= 3");
  const spanish = r.json.data.courses.find((c) => c.slug === "spanish");
  assert(Boolean(spanish), "spanish course exists");
  const spanishId = spanish.id;

  // search courses
  r = await req("GET", "/api/courses?q=span");
  assert(r.status === 200 && r.json.data.courses.some((c) => c.slug === "spanish"), "course search hit");
  r = await req("GET", "/api/courses?q=.*");
  assert(r.status === 200 && r.json.data.courses.length === 0, "course search regex escaped (no wildcard leak)");

  // set active course
  r = await req("PATCH", "/api/settings", { courseId: spanishId });
  assert(r.status === 200 && r.json.data.user.activeCourseId === spanishId, "settings set course");

  // locked-field PATCH -> 400
  r = await req("PATCH", "/api/profile", { xp: 99999 });
  assert(r.status === 400, "profile locked field xp 400");

  // path
  r = await req("GET", `/api/path?courseId=${spanishId}`);
  assert(r.status === 200 && r.json.data.units.length >= 3, "path has >=3 units");
  const firstLesson = r.json.data.units[0].lessons[0];
  const secondLesson = r.json.data.units[0].lessons[1];
  assert(firstLesson.state === "current", "first lesson is current");
  assert(secondLesson.state === "locked", "second lesson locked initially");

  // locked lesson start -> 403
  r = await req("POST", `/api/lessons/${secondLesson.id}/start`, { mode: "learn" });
  assert(r.status === 403, "locked lesson start 403", `got ${r.status}`);

  // start first lesson
  r = await req("POST", `/api/lessons/${firstLesson.id}/start`, { mode: "learn" });
  assert(r.status === 201, "start lesson 201", `got ${r.status} ${r.text.slice(0, 200)}`);
  const attemptId = r.json.data.attemptId;
  const exercises = r.json.data.exercises;
  assert(exercises.length >= 6, `lesson has >=6 exercises (got ${exercises.length})`);
  assert(!("correctAnswer" in exercises[0]), "exercises hide correctAnswer");
  const types = new Set(exercises.map((e) => e.type));
  assert(types.has("multiple-choice") && types.has("matching") && types.has("translate"), "lesson mixes exercise types");

  // answer all exercises: first wrong, rest correct (need correct answers -> fetch via answering? use known seed answers)
  // Seed lesson 1 answers in order: Hola, Buenos, Buenos días, matching, listening MC, Por favor, Muchas gracias, luego
  const answers = [
    "Adiós", // intentionally wrong (correct: Hola)
    "Buenos",
    "Buenos días",
    ["Hola=Hello", "Adiós=Goodbye", "Gracias=Thank you"],
    "Good afternoon, how are you?",
    "Por favor",
    "Muchas gracias",
    "luego",
  ];
  let last = null;
  for (let i = 0; i < exercises.length; i++) {
    r = await req("POST", `/api/attempts/${attemptId}/answer`, { exerciseId: exercises[i].id, answer: answers[i] });
    assert(r.status === 200, `answer ${i + 1} 200`, `got ${r.status} ${r.text.slice(0, 200)}`);
    if (i === 0) assert(r.json.data.correct === false && r.json.data.hearts === 4, "wrong answer loses a heart (5->4)");
    last = r.json.data;
  }
  assert(last.finished === true && last.completion, "lesson finished with completion");
  assert(last.completion.correctCount === exercises.length - 1, "7/8 correct");
  assert(last.completion.accuracy === 88, `accuracy 88 (got ${last.completion.accuracy})`);
  // XP: 7 correct *2 =14 + learn bonus 5 = 19 (no perfect bonus)
  assert(last.completion.xpEarned === 19, `xpEarned 19 (got ${last.completion.xpEarned})`);
  assert(last.completion.gemsEarned === 5, "gems earned 5");
  assert(last.completion.streak === 1, "streak incremented to 1");

  // me reflects server-side XP/streak/hearts
  r = await req("GET", "/api/auth/me");
  assert(r.json.data.user.xp === 19, `server XP 19 (got ${r.json.data.user.xp})`);
  assert(r.json.data.user.streak === 1, "server streak 1");
  assert(r.json.data.user.hearts === 4, "server hearts 4");
  assert(r.json.data.user.gems === 105, "server gems 105");
  assert(r.json.data.user.lessonsCompleted === 1, "lessonsCompleted 1");

  // path now: first completed, second current
  r = await req("GET", `/api/path?courseId=${spanishId}`);
  assert(r.json.data.units[0].lessons[0].state === "completed", "first lesson completed on path");
  assert(r.json.data.units[0].lessons[0].crownLevel === 1, "crown level 1");
  assert(r.json.data.units[0].lessons[1].state === "current", "second lesson now current");

  // cross-user attempt access -> 404 (ownership hiding): use a fake-but-valid id
  r = await req("GET", "/api/attempts/507f1f77bcf86cd799439011");
  assert(r.status === 404, "foreign attempt 404");

  // leaderboard includes seeded learners + self
  r = await req("GET", "/api/leaderboard");
  assert(r.status === 200 && r.json.data.entries.length >= 10, "leaderboard >=10 entries");
  assert(r.json.data.entries.some((e) => e.userId === userId), "leaderboard includes self");
  assert(r.json.data.entries[0].weeklyXp >= r.json.data.entries[1].weeklyXp, "leaderboard sorted desc");

  // quests: progress reflects weekly XP (19 -> daily-10 claimable)
  r = await req("GET", "/api/quests");
  assert(r.status === 200 && r.json.data.quests.length === 3, "3 quests");
  const q10 = r.json.data.quests.find((q) => q.id === "daily-10");
  assert(q10.claimable === true, "daily-10 claimable after 19 XP");
  r = await req("POST", "/api/quests/daily-10/claim", {});
  assert(r.status === 200 && r.json.data.rewardGems === 10, "claim quest +10 gems");
  r = await req("POST", "/api/quests/daily-10/claim", {});
  assert(r.status === 409, "double claim 409");

  // shop: buy streak freeze (200 gems) — user has 115, insufficient -> 400; buy outfit-coral 150 -> insufficient too. Use heart refill? 350 no.
  // Instead verify insufficient funds path, then buy cheapest via quest gems? User gems now 115. Cheapest is 150. So expect 400.
  r = await req("POST", "/api/shop/buy", { itemId: "outfit-coral" });
  assert(r.status === 400, "insufficient gems purchase 400", `got ${r.status}`);
  // unknown item -> 404
  r = await req("POST", "/api/shop/buy", { itemId: "nope-item" });
  assert(r.status === 404, "unknown shop item 404");
  // shop list
  r = await req("GET", "/api/shop");
  assert(r.status === 200 && r.json.data.items.length >= 5, "shop items >=5");

  // demo login + shop purchase success path (demo has 140 gems; outfit-coral 150 insufficient... use demo after quest? demo weeklyXp 64 -> claim daily-50 = +50 -> 190 -> buy outfit-coral 150)
  cookie = "";
  r = await req("POST", "/api/auth/login", { email: "demo@lingua.test", password: "Demo1234!" }, false);
  assert(r.status === 200, "demo login 200");
  r = await req("POST", "/api/quests/daily-50/claim", {});
  assert(r.status === 200, "demo claim daily-50", `got ${r.status} ${r.text.slice(0,150)}`);
  r = await req("POST", "/api/shop/buy", { itemId: "outfit-coral" });
  assert(r.status === 200 && r.json.data.avatarColor === "#ff4b4b", "demo buys outfit-coral", `got ${r.status} ${r.text.slice(0,200)}`);
  r = await req("POST", "/api/shop/buy", { itemId: "outfit-coral" });
  assert(r.status === 409, "re-buy owned outfit 409");

  // profile patch locked color (gold not owned) -> 400; owned coral -> 200
  r = await req("PATCH", "/api/profile", { avatarColor: "#ffc800" });
  assert(r.status === 400, "locked avatar color 400");
  r = await req("PATCH", "/api/profile", { displayName: "Demo Learner" });
  assert(r.status === 200, "profile patch displayName 200");

  // logout then reuse -> me null
  r = await req("POST", "/api/auth/logout", {});
  assert(r.status === 200, "logout 200");
  cookie = "";
  r = await req("GET", "/api/courses", undefined, false);
  assert(r.status === 401, "after logout courses 401");

  console.log(`\nSMOKE PASSED: ${passed} assertions`);
}

main().catch((e) => { console.error(e); process.exit(1); });
