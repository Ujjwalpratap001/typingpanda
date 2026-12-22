# 🐼 Typing Panda

🌐 **[Open Typing Panda — Live Website](https://typing-panda.web.app/)**

A free typing-practice website with a **Premium Editorial** visual identity: Slate Navy `#17232F`, Warm Orange `#FF7043`, and Soft Off-White `#F5F4EE`. Classic, Glassmorphism, Pastel, and other colour themes remain available.
Plain HTML + CSS + JavaScript (ES modules) — **no build step**. Optional Firebase for accounts, cloud sync, leaderboards and friends.

## 1. Deploy this repository with Firebase Hosting

The project is plain HTML, CSS and JavaScript. The repository root is the Hosting public directory, so there is **no npm install or build step**. Firebase Hosting is configured in `firebase.json` for the existing `typing-panda` project.

Live URL: https://typing-panda.web.app/

### One-time GitHub automatic deployment setup

1. Install the Firebase CLI: `npm install -g firebase-tools`.
2. From this repository folder, run `firebase login`.
3. Make sure Hosting is initialized for project `typing-panda`. If it is not, run `firebase init hosting`, select the existing project, use `.` as the public directory, and keep the existing `index.html` and `404.html` files.
4. Run `firebase init hosting:github` and select **UjjwalPratap001/typingpanda** with **main** as the live deployment branch.
5. The Firebase CLI creates the GitHub Actions workflow files and adds the deployment service-account key to the repository as the `FIREBASE_SERVICE_ACCOUNT_TYPING_PANDA` secret. Commit and push the generated `.github/workflows/` files if the CLI has not pushed them already.

After this one-time setup, every push to `main` automatically deploys the latest site to Firebase Hosting. Pull requests can use Firebase preview URLs before merging.

Manual deployment, when needed: `firebase deploy --only hosting`.

To run locally without deploying: `python3 -m http.server 8000` in this folder, then open http://localhost:8000 (ES modules need HTTP, not `file://`).

## 2. Turn on accounts, leaderboards, friends (Firebase)

1. Create a Firebase project → add a **Web app** → copy its config into `js/firebase-config.js` (these keys are public identifiers, not secrets).
2. **Authentication → Sign-in method**: enable Email/Password, Google, (GitHub optional — needs a GitHub OAuth app). Add your Pages domain under **Authorized domains**.
3. **Firestore Database → Create database.** Open the **Rules** tab, paste `firestore.rules`, Publish.
4. **Indexes:** import `firestore.indexes.json` (Firebase CLI: `firebase deploy --only firestore:indexes`) — or just open the site, and click the index link Firestore prints in the browser console the first time a page needs one.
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
