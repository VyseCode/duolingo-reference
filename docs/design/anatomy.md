# Lingua — Design Anatomy (Duolingo-web-inspired, fictional brand)

## Layout (desktop ≥1024px)
- **Left rail (256px, fixed):** brand mark + wordmark top; vertical nav (Learn, Leaderboard, Quests, Shop, Profile, More/Settings); bottom: user chip. White bg, right border 2px #e5e5e5.
- **Center column (max-w ~600px, scrolls):** course header (flag badge + course name + units count), unit banners (full-width colored rounded-2xl blocks), winding lesson nodes (circular 64px buttons offset alternately ±40px), guidebook cards.
- **Right rail (368px, fixed, hidden <1280px → stacked below):** leaderboard card (top 5 + you), daily quests card (progress bars + claim), shop promo card. Cards: white, 2px border #e5e5e5, rounded-2xl.
- **Top bar (in center, sticky):** gems (blue), hearts (red), streak flame (orange), XP — chunky pill counters with SVG icons.
- **Lesson player:** full-screen takeover: top progress bar (segmented, green fill), close X left, hearts right; centered exercise card; bottom action bar (Skip / Check) with 3D bottom-border buttons; feedback banner (green/red) slides up on check.

## Typography
Geometric rounded sans (system stack: ui-rounded, "Nunito", system-ui fallback — no proprietary font loaded). Weights 700/800 for headings & buttons (uppercase, letter-spacing .8px on chunky buttons), 400/600 body. Scale: 13/15/17/19/24/32.

## Color tokens (globals.css :root)
- --green: #58cc02 (primary), --green-dark: #58a700 (3D edge), --green-light: #d7ffb8
- --red: #ff4b4b, --red-dark: #ea2b2b, --red-light: #ffdfe0
- --blue: #1cb0f6, --blue-dark: #1899d6, --blue-light: #ddf4ff
- --orange: #ff9600, --orange-dark: #e08600
- --yellow: #ffc800, --purple: #ce82ff
- --text: #4b4b4b, --text-muted: #afafaf, --border: #e5e5e5, --bg: #ffffff, --bg-soft: #f7f7f7
- Unit colors cycle: green, blue, orange, purple, red, yellow.

## Signature components
- **ChunkyButton:** rounded-xl, uppercase bold, `border-bottom: 4px solid <dark>` + `active:translate-y-[2px]` press effect (the 3D Duolingo button feel).
- **LessonNode:** 64px circle, bottom-border 6px darker shade, icon inside (star/check/lock/book), crown badge overlay, tooltip label on hover, "START" bubble for current lesson.
- **UnitBanner:** colored rounded-2xl, white bold title + guide text, book icon button right.
- **CounterPill:** icon + bold colored number.
- **ProgressBar:** 16px rounded track #e5e5e5, green fill with lighter inner stripe.

## Icons
Inline SVG set (24px grid, stroke 2, rounded): star, check, lock, book, flame, gem, heart, trophy, chest/quest target, shop bag, user, gear, home, play/speaker, x, chevron. No emoji as UI icons. Flags = colored text badges (ES/FR/DE) — content, not icons.

## Responsive
- ≥1280: 3 columns. 1024–1279: left rail + center (right rail hidden, accessible via pages). <1024: left rail collapses to top bar + bottom nav; center full width; lesson nodes centered.

## Motion
120–200ms ease-out transitions; button press translate; feedback banner slide-up; node hover scale 1.05. `prefers-reduced-motion` respected.
