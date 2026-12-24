# Keyverse (`keyversegames.com`) — GitHub Copilot Instructions

## 1. Repository Overview
- **Repository / Domain:** `4t47bc8cmv-sys.github.io` (`https://keyversegames.com/`)
- **Structure:** Static HTML5 Mac shortcut training site featuring:
  - `index.html` — Homepage, game directory, and editorial Mac shortcut guides.
  - `games/` — Core 10 Mac shortcut games (`v1g1-first-steps.html` through `v4g2-text-mastery.html`), plus `desktop-meltdown.html`, `daily-speedrun.html`, and `arcade-retention.js`.
  - `guides/` — Editorial macOS shortcut guides & troubleshooting articles.
  - `js/` — Shared client modules (`keyverse-audio.js`, `keyverse-dj-studio.js`, `keyverse-nav.js`).
  - `login.html` & `multiplayer/` — Supabase auth, split-screen multiplayer, and `kv-score-tracker.js`.
  - `scripts/` & `.github/workflows/` — Daily social poster, growth radar, weekly bug checker, and AdSense/SEO guardrail.

## 2. Audio & `.mp3` Preservation
- **Always preserve** all existing `.mp3` sound files under `sounds/` (`anime`, `cyber`, `harbor`, `katana`) and their Web Audio triggers in `js/keyverse-audio.js` untouched (including the 4.0s max SFX playback cap).

## 3. Crawlable Game Guides & SEO/AdSense Rules
- **Always retain** the 400+ word crawlable HTML shortcut guides beneath all 10 game canvases (`games/v1g1-first-steps.html`–`games/v4g2-text-mastery.html`), as well as on `desktop-meltdown.html` and `daily-speedrun.html`.
- Keep self-referencing `<link rel="canonical" href="https://keyversegames.com/...">` tags on all public HTML pages, and keep internal homepage links pointing to `/` (never `index.html` or `../index.html`).
- Keep `adsbygoogle.js` and `<meta name="google-adsense-account">` isolated to editorial pages (`index.html`, `about.html`, `guides/*.html`), and keep `noindex, nofollow` on `login.html` and `multiplayer/*.html`.

## 4. Apple Product Branding
- **Always use Apple product branding:** `"Magic Keyboard"`, `"Magic Mouse"`, and `"Magic Trackpad"` in UI copy, comparisons, and marketing text (never generic `"keyboard"` or `"mouse"`).

## 5. Analytics, Social Sharing & Auth Flows
- Preserve Google Analytics (`G-HPCMTG7133`) across all public pages.
- Preserve `Challenge a Friend` and Ghost DNA tracking (`challenge_link_opened`, `viral_share_click`, `ghost_race_started`, `ghost_race_won`) in `multiplayer/kv-score-tracker.js`.
- Preserve `scripts/post-daily-tip.mjs` (9:00 AM CDT daily social poster across Discord, Bluesky, Mastodon, and Make.com).
- Preserve the `Veteran USMC` universal free trial / open login flow (`FREE_TRIAL_ENABLED`) in `login.html` and `multiplayer/login.html`.

## 6. Bluesky Character Limit Rule
- In `scripts/post-daily-tip.mjs`, keep `blueskyText` strictly `<= 295` graphemes without raw URLs in the text body (since `app.bsky.embed.external` already attaches the clickable link card).

## 7. Pre-Commit Verification
- Always run a JS/HTML syntax check (`node --check` or JavaScriptCore `jsc` + `node scripts/adsense-guardrail.mjs`) before committing or opening a PR.
