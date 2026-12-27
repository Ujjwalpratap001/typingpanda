# 🐼 Typing Panda

<p align="center">
  Made with ❤️ by<br/>
  <strong>Created & Developed by Ujjwal Pratap Singh</strong><br/>
  Second-year B.Tech Computer Science & Engineering Student<br/>
  GLA University, Mathura<br/>
  <strong>4,000+ LinkedIn Followers</strong>
</p>

<p align="center">
  <a href="https://www.linkedin.com/in/ujjwalpratap624604" target="_blank" rel="noopener noreferrer">
    <img src="https://camo.githubusercontent.com/a82f8937018c39f84e48c2ac89e46c11e6a7c065633e9c1d9f4799384916fb81/68747470733a2f2f696d672e736869656c64732e696f2f62616467652f4c494e4b4544494e2d464f4c4c4f575f554a4a57414c2d3041363643323f7374796c653d666f722d7468652d6261646765266c6f676f3d6c696e6b6564696e266c6f676f436f6c6f723d7768697465" alt="Follow Ujjwal Pratap on LinkedIn" />
  </a>
  <a href="https://leetcode.com/u/ujjavalpratap/" target="_blank" rel="noopener noreferrer">
    <img src="https://camo.githubusercontent.com/725bb7fd8f5964d1e7787d78d9646ca4dc1be7c11a15b1795b3dcd8ddee4a618/68747470733a2f2f696d672e736869656c64732e696f2f62616467652f4c454554434f44452d564945575f50524f46494c452d4646413131363f7374796c653d666f722d7468652d6261646765266c6f676f3d6c656574636f6465266c6f676f436f6c6f723d626c61636b" alt="Ujjwal Pratap on LeetCode" />
  </a>
  <a href="https://github.com/UjjwalPratap001" target="_blank" rel="noopener noreferrer">
    <img src="https://camo.githubusercontent.com/658cff91c119d66a8101e98d3218b9d74ab3b017ff94720571bfded53414f2ba/68747470733a2f2f696d672e736869656c64732e696f2f62616467652f4749544855422d564945575f50524f46494c452d3138313731373f7374796c653d666f722d7468652d6261646765266c6f676f3d676974687562266c6f676f436f6c6f723d7768697465" alt="Ujjwal Pratap on GitHub" />
  </a>
</p>

<p align="center">
  <a href="https://typing-panda.web.app/" target="_blank" rel="noopener noreferrer"><strong>Home</strong></a> ·
  <a href="https://typing-panda.web.app/practice" target="_blank" rel="noopener noreferrer"><strong>Practice</strong></a> ·
  <a href="https://typing-panda.web.app/learn" target="_blank" rel="noopener noreferrer"><strong>Learn</strong></a> ·
  <a href="https://typing-panda.web.app/leaderboards" target="_blank" rel="noopener noreferrer"><strong>Leaderboard</strong></a> ·
  <a href="https://typing-panda.web.app/about" target="_blank" rel="noopener noreferrer"><strong>About</strong></a>
</p>

---

## About Typing Panda

**Typing Panda** is a free online platform for improving typing speed, accuracy, and consistency.  
It offers focused typing practice, structured lessons, performance insights, leaderboards, and progress tracking.  
Its goal is to make daily typing practice simple, engaging, and measurable.

## About Ujjwal Pratap

**Ujjwal Pratap Singh** is a second-year B.Tech Computer Science & Engineering student at **GLA University, Mathura**, and the creator and developer of Typing Panda.  
With thousands of hands-on typing attempts, he brings practical experience with WPM, raw speed, accuracy, consistency, and the details that make a typing experience genuinely useful.

- **Tests completed:** 2,565
- **Time spent typing:** 64h 05m 59s
- **Estimated words typed:** 32,834
- **Estimated key presses:** ~197,004

*Key presses are estimated as 32,834 words × 6 keystrokes per word (five characters plus a space); this is an estimate, not an exact device-recorded count.*

### Speed, accuracy & consistency

| Performance metric | Personal best | Overall average | Last 10 tests |
|:--|--:|--:|--:|
| WPM | **98** | 60 | 64 |
| Raw WPM | **100** | 67 | 71 |
| Accuracy | **100%** | 94% | 96% |
| Consistency | **94%** | 69% | 72% |

### Another practice-session snapshot

| Session metric | Result |
|:--|--:|
| Tests started | **1,428** |
| Tests completed | **1,000 (70%)** |
| Typing time | **10h 36m 48s** |
| Restarts per completed test | **0.4** |

**Keystroke estimate:** approximately 197,004 key presses, calculated from 32,834 estimated words × 6 keystrokes per word (five characters plus a space). This is an estimate, not an exact device-recorded count.

## Design & Technology

Typing Panda has a **Premium Editorial** visual identity built around Slate Navy `#17232F`, Warm Orange `#FF7043`, and Soft Off-White `#F5F4EE`. Classic, Glassmorphism, Pastel, and other colour themes are also available.

Built with plain **HTML, CSS, and JavaScript (ES modules)** — no build step required. Firebase powers optional accounts, cloud sync, leaderboards, and friends.

## 1. Website hosting (Firebase Hosting, canonical domain)

**Live URL (canonical):** https://typing-panda.web.app/

The canonical public website is Firebase Hosting at https://typing-panda.web.app/. Every push to `main` runs the project checks and automatically deploys the site to Firebase Hosting through `.github/workflows/project-checks.yml`. The GitHub Pages copy is a legacy mirror; Firebase Hosting is the preferred public URL. There is no npm install or build step.

The canonical site uses clean URLs with page-specific HTML metadata: `/` (Home), `/practice`, `/learn`, `/leaderboards` and `/about`. Firebase Hosting serves a separate HTML entry point for each indexable page and routes account-only pages to a `noindex` application shell. The GitHub Pages mirror retains hash-route compatibility.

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

`/` Home · `/practice` Practice · `/learn` (lesson selection in query parameters) · `/leaderboards` (filters kept in the URL) · `/about` About · `/settings` · `/login` · `/account` · `/account-settings` · `/profile` · `/profile/:username` · `/friends` · plus `terms-of-service.html`, `privacy-policy.html`, `security-policy.html`.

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
