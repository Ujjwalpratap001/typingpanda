# 🐼 Typing Panda

<p align="center">
  <strong>Created & developed by Ujjwal Pratap Singh</strong><br/>
  B.Tech Computer Science & Engineering Student · GLA University
</p>

<p align="center">
  <a href="https://www.linkedin.com/in/ujjwalpratap624604">
    <img src="https://img.shields.io/badge/LINKEDIN-FOLLOW_UJJWAL-0A66C2?style=for-the-badge&logo=linkedin&logoColor=white" alt="Follow Ujjwal Pratap on LinkedIn" />
  </a>
  <a href="https://leetcode.com/u/ujjavalpratap/">
    <img src="https://img.shields.io/badge/LEETCODE-VIEW_PROFILE-FFA116?style=for-the-badge&logo=leetcode&logoColor=black" alt="Ujjwal Pratap on LeetCode" />
  </a>
  <a href="https://github.com/UjjwalPratap001">
    <img src="https://img.shields.io/badge/GITHUB-VIEW_PROFILE-181717?style=for-the-badge&logo=github&logoColor=white" alt="Ujjwal Pratap on GitHub" />
  </a>
</p>

<p align="center">
  <a href="https://typing-panda.web.app/"><strong>🌐 Visit Typing Panda</strong></a>
  &nbsp;·&nbsp;
  <a href="https://github.com/UjjwalPratap001/typingpanda"><strong>💻 Explore the Source Code</strong></a>
</p>

<p align="center">
  <em>Connect with the developer: follow on LinkedIn, explore coding solutions on LeetCode, and check out more projects on GitHub.</em>
</p>

---

A free typing-practice website with a **Premium Editorial** visual identity: Slate Navy `#17232F`, Warm Orange `#FF7043`, and Soft Off-White `#F5F4EE`. Classic, Glassmorphism, Pastel, and other colour themes remain available.
Plain HTML + CSS + JavaScript (ES modules) — **no build step**. Firebase powers optional accounts, cloud sync, leaderboards and friends.

## 1. Website hosting (Firebase Hosting, canonical domain)

**Live URL (canonical):** https://typing-panda.web.app/

The canonical public website is Firebase Hosting at https://typing-panda.web.app/ — every push to `main` auto-deploys there via the GitHub Actions workflow (`.github/workflows/project-checks.yml`). The GitHub Pages copy (ujjwalpratap001.github.io/typingpanda) is only a mirror; all canonical/OG/sitemap URLs point to typing-panda.web.app so search engines index one domain. There is no npm install or build step.

Every push to `main` updates the Firebase Hosting site (and the GitHub Pages mirror). The `404.html` file handles client-side routes such as Learn, About and profile pages when a route is opened directly or refreshed.

To run locally without deploying: `python3 -m http.server 8000` in this folder, then open http://localhost:8000 (ES modules need HTTP, not `file://`).

## 2. Firebase backend (accounts, leaderboards and friends)

Firebase Hosting serves the canonical public website (https://typing-panda.web.app/); Firebase also powers the backend services below.

1. The existing Firebase project is `typing-panda`. Keep its web configuration in `js/firebase-config.js`.
2. **Authentication → Sign-in method**: enable Email/Password and Google (GitHub optional — needs a GitHub OAuth app). Add `typing-panda.web.app` (and `ujjwalpratap001.github.io` for the mirror) to Firebase Authentication's **Authorized domains**.
3. **Firestore Database → Rules**: the project's existing rules are in `firestore.rules`. Do not replace them unless you intentionally change the backend security model.
4. **Indexes:** import `firestore.indexes.json` (Firebase CLI: `firebase deploy --only firestore:indexes`) — or open the site and follow the index link Firestore prints in the browser console when a page first needs one.
5. Quotes: approved community quotes live in the `quotes` collection (add documents with `text, author, source, language, approvalStatus: "approved"`). Submissions arrive in `quoteSubmissions`, reports in `reports` — review them in the Firebase console.
6. Optional: set `supportEmail` / `repoUrl` in `js/site-config.js`.

No environment variables are used — everything is in `js/firebase-config.js` and `js/site-config.js`.

## Routes
`/#/` practice · `/#/learn` (`?lesson=home-1`) · `/#/leaderboards` (filters kept in the URL) · `/#/about` · `/#/settings` · `/#/login` · `/#/account` · `/#/account-settings` · `/#/profile` · `/#/profile/:username` · `/#/friends` · plus `terms-of-service.html`, `privacy-policy.html`, `security-policy.html`.

## Firestore collections
`users` (public basics) · `profileDetails` (bio/social, readable only if profile is public) · `usernames` (uniqueness) · `results` · `resultEvents` (keystroke data for replay) · `leaderboardEntries` (speed bests) · `leaderboardStats` / `leaderboardDailyStats` (server-maintained activity totals) · `leaderboardProcessedSessions` / `activityBackfillState` (idempotency markers) · `userSettings` · `friends` · `notifications` · `quotes` · `quoteSubmissions` · `quoteRatings` · `reports`.

## Project layout
```
index.html  404.html  css/styles.css
js/engine.js        typing engine (no DOM; replayable from events)   js/typing-ui.js  typing surface
js/results.js       result building, validation, PBs, XP, streaks    js/replay.js     replay
js/settings.js      typed settings schema                            js/commands.js   command palette
js/backend.js       Firebase wrapper (inactive until configured)     js/pages/*       one file per page
```

Engine unit tests: `node tests/engine.test.mjs`.

## Activity leaderboards and data integrity
- **Most Active** ranks valid typing sessions by active typing time. Active time is estimated from consecutive recorded key events no more than 2 seconds apart; idle gaps are excluded and the total is capped by the test duration.
- **Most Typed** ranks valid sessions by accumulated words, characters and keystrokes. Both activity boards offer daily and all-time views and are maintained by server-side Cloud Functions. Client accounts cannot write aggregate leaderboard documents.
- Cloud Functions backfill older eligible Firestore results once per account and process new sessions idempotently. Historical result documents remain the source of truth for the account activity heatmap.
- Speed boards continue to show each user's best valid result for the selected test settings. XP, level, streaks and achievements remain derived from stored results.
- Cloud Functions use Node.js 22. Deploying them requires a Firebase project on the **Blaze (pay-as-you-go) plan**, billing enabled, and a GitHub Actions secret named FIREBASE_SERVICE_ACCOUNT_TYPING_PANDA with deployment permissions.
- Result validation is enforced by client checks and Firestore Security Rules, but rules cannot catch every cheat. The active-time metric is a key-event heuristic, not perfect human-presence detection.
