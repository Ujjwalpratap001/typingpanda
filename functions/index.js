"use strict";

const { initializeApp } = require("firebase-admin/app");
const { getFirestore, FieldValue, Timestamp } = require("firebase-admin/firestore");
const { getAuth } = require("firebase-admin/auth");
const { onDocumentCreated, onDocumentDeleted, onDocumentWritten } = require("firebase-functions/v2/firestore");
const { onCall, HttpsError } = require("firebase-functions/v2/https");
const {
  isRankableResult,
  calculateSessionMetrics,
  normalizeDayKey
} = require("./metrics");

initializeApp();
const db = getFirestore();
const PAGE_SIZE = 400;

function safeUsername(profile, result) {
  return String((profile && profile.username) || result.username || "user").slice(0, 20);
}

async function readProfile(uid) {
  const snapshot = await db.collection("users").doc(uid).get();
  return snapshot.exists ? snapshot.data() : null;
}

async function readEvents(resultId) {
  const snapshot = await db.collection("resultEvents").doc(resultId).get();
  return snapshot.exists ? snapshot.data().data : null;
}

function isPublicProfile(profile) {
  return !!profile && profile.publicProfile !== false;
}

function isPublicLeaderboard(profile) {
  return !!profile && profile.leaderboardOptOut !== true;
}

async function applyResultContribution(resultId, result, profile) {
  if (!result || !result.userId) return false;
  const owner = profile || await readProfile(result.userId);
  if (!owner || !isRankableResult(result)) return false;

  const eventPayload = await readEvents(resultId);
  const metrics = calculateSessionMetrics(result, eventPayload);
  if (!metrics) return false;

  const uid = result.userId;
  const dayKey = normalizeDayKey(result.dayKey, result.clientCreatedAt || result.createdAt);
  const visibility = {
    public: isPublicLeaderboard(owner, result),
    publicProfile: isPublicProfile(owner)
  };
  const username = safeUsername(owner, result);

  const resultRef = db.collection("results").doc(resultId);
  const markerRef = db.collection("leaderboardProcessedSessions").doc(resultId);
  const allTimeRef = db.collection("leaderboardStats").doc(uid);
  const dailyRef = db.collection("leaderboardDailyStats").doc(dayKey + "~" + uid);

  await db.runTransaction(async transaction => {
    const [storedResult, marker, daily] = await Promise.all([
      transaction.get(resultRef),
      transaction.get(markerRef),
      transaction.get(dailyRef)
    ]);
    if (!storedResult.exists || storedResult.data().userId !== uid || marker.exists) return;

    transaction.set(dailyRef, {
      userId: uid,
      username,
      dayKey,
      activeSeconds: FieldValue.increment(metrics.activeSeconds),
      activeDays: 1,
      activeSessions: FieldValue.increment(1),
      wordsTyped: FieldValue.increment(metrics.wordsTyped),
      charactersTyped: FieldValue.increment(metrics.charactersTyped),
      keystrokes: FieldValue.increment(metrics.keystrokes),
      ...visibility,
      updatedAt: FieldValue.serverTimestamp()
    }, { merge: true });

    transaction.set(allTimeRef, {
      userId: uid,
      username,
      activeSeconds: FieldValue.increment(metrics.activeSeconds),
      activeDays: FieldValue.increment(daily.exists ? 0 : 1),
      activeSessions: FieldValue.increment(1),
      wordsTyped: FieldValue.increment(metrics.wordsTyped),
      charactersTyped: FieldValue.increment(metrics.charactersTyped),
      keystrokes: FieldValue.increment(metrics.keystrokes),
      ...visibility,
      updatedAt: FieldValue.serverTimestamp()
    }, { merge: true });

    transaction.create(markerRef, {
      userId: uid,
      dayKey,
      ...metrics,
      createdAt: FieldValue.serverTimestamp()
    });
  });
  return true;
}

exports.aggregateTypingResult = onDocumentCreated(
  { document: "results/{resultId}", retry: true },
  async event => {
    const result = event.data && event.data.data();
    if (result) await applyResultContribution(event.params.resultId, result);
  }
);

exports.removeTypingResultContribution = onDocumentDeleted(
  { document: "results/{resultId}", retry: true },
  async event => {
    const markerRef = db.collection("leaderboardProcessedSessions").doc(event.params.resultId);
    await db.runTransaction(async transaction => {
      const marker = await transaction.get(markerRef);
      if (!marker.exists) return;

      const contribution = marker.data();
      const allTimeRef = db.collection("leaderboardStats").doc(contribution.userId);
      const dailyRef = db.collection("leaderboardDailyStats")
        .doc(contribution.dayKey + "~" + contribution.userId);
      const [allTime, daily] = await Promise.all([
        transaction.get(allTimeRef),
        transaction.get(dailyRef)
      ]);

      const lastSessionOnDay = daily.exists && Number(daily.data().activeSessions) <= 1;
      if (daily.exists) {
        if (lastSessionOnDay) {
          transaction.delete(dailyRef);
        } else {
          transaction.update(dailyRef, {
            activeSeconds: FieldValue.increment(-Number(contribution.activeSeconds || 0)),
            activeSessions: FieldValue.increment(-1),
            wordsTyped: FieldValue.increment(-Number(contribution.wordsTyped || 0)),
            charactersTyped: FieldValue.increment(-Number(contribution.charactersTyped || 0)),
            keystrokes: FieldValue.increment(-Number(contribution.keystrokes || 0)),
            updatedAt: FieldValue.serverTimestamp()
          });
        }
      }

      if (allTime.exists) {
        const allData = allTime.data();
        transaction.update(allTimeRef, {
          activeSeconds: FieldValue.increment(-Number(contribution.activeSeconds || 0)),
          activeDays: FieldValue.increment(lastSessionOnDay ? -1 : 0),
          activeSessions: FieldValue.increment(-1),
          wordsTyped: FieldValue.increment(-Number(contribution.wordsTyped || 0)),
          charactersTyped: FieldValue.increment(-Number(contribution.charactersTyped || 0)),
          keystrokes: FieldValue.increment(-Number(contribution.keystrokes || 0)),
          updatedAt: FieldValue.serverTimestamp()
        });
        if (Number(allData.activeSessions) <= 1) transaction.delete(allTimeRef);
      }
      transaction.delete(markerRef);
    });
  }
);

async function backfillUser(uid) {
  const stateRef = db.collection("activityBackfillState").doc(uid);
  const state = await stateRef.get();
  if (state.exists && state.data().version === 1) {
    return { alreadyComplete: true, processed: 0 };
  }

  let cursor = null;
  let processed = 0;
  while (true) {
    let query = db.collection("results")
      .where("userId", "==", uid)
      .orderBy("createdAt", "desc")
      .limit(PAGE_SIZE);
    if (cursor) query = query.startAfter(cursor);
    const page = await query.get();
    if (page.empty) break;
    const profile = await readProfile(uid);
    if (!profile) throw new Error("The account profile no longer exists.");

    for (let i = 0; i < page.docs.length; i += 10) {
      const batch = page.docs.slice(i, i + 10);
      await Promise.all(batch.map(async snapshot => {
        await applyResultContribution(snapshot.id, snapshot.data(), profile);
        processed++;
      }));
    }

    cursor = page.docs[page.docs.length - 1];
    if (page.docs.length < PAGE_SIZE) break;
  }

  await stateRef.set({
    version: 1,
    processed,
    completedAt: FieldValue.serverTimestamp()
  });
  return { alreadyComplete: false, processed };
}

exports.backfillMyActivityStats = onCall(
  { timeoutSeconds: 540, memory: "1GiB" },
  async request => {
    if (!request.auth) throw new HttpsError("unauthenticated", "Sign in to rebuild your activity statistics.");
    try {
      return await backfillUser(request.auth.uid);
    } catch (error) {
      console.error("Activity statistics backfill failed", request.auth.uid, error);
      throw new HttpsError("internal", "Activity statistics could not be rebuilt. Please retry.");
    }
  }
);

async function updateUserStatsVisibility(uid, profile) {
  const patch = {
    username: safeUsername(profile, {}),
    public: profile.leaderboardOptOut !== true,
    publicProfile: isPublicProfile(profile),
    updatedAt: FieldValue.serverTimestamp()
  };

  for (const collectionName of ["leaderboardStats", "leaderboardDailyStats"]) {
    let cursor = null;
    while (true) {
      let query = db.collection(collectionName).where("userId", "==", uid).limit(PAGE_SIZE);
      if (cursor) query = query.startAfter(cursor);
      const page = await query.get();
      if (page.empty) break;
      const batch = db.batch();
      page.docs.forEach(document => batch.update(document.ref, patch));
      await batch.commit();
      cursor = page.docs[page.docs.length - 1];
      if (page.docs.length < PAGE_SIZE) break;
    }
  }
}

async function deleteByUser(collectionName, uid) {
  let cursor = null;
  while (true) {
    let query = db.collection(collectionName).where("userId", "==", uid).limit(PAGE_SIZE);
    if (cursor) query = query.startAfter(cursor);
    const page = await query.get();
    if (page.empty) break;
    const batch = db.batch();
    page.docs.forEach(document => batch.delete(document.ref));
    await batch.commit();
    cursor = page.docs[page.docs.length - 1];
    if (page.docs.length < PAGE_SIZE) break;
  }
}

async function removeUserStats(uid) {
  await Promise.all([
    db.collection("leaderboardStats").doc(uid).delete(),
    db.collection("activityBackfillState").doc(uid).delete(),
    deleteByUser("leaderboardDailyStats", uid),
    deleteByUser("leaderboardProcessedSessions", uid)
  ]);
}

exports.syncUserActivityPrivacy = onDocumentWritten("users/{uid}", async event => {
  const after = event.data && event.data.after;
  if (after && after.exists) {
    await updateUserStatsVisibility(event.params.uid, after.data());
  } else {
    await removeUserStats(event.params.uid);
  }
});


// Private owner analytics endpoint. Authorization is enforced server-side; hiding
// the route or checking a client-side UID is never treated as access control.
const ANALYTICS_ADMIN_UID = "2dlOcSryMlOczFEHat5OMXtyQq62";
exports.getAdminAnalytics = onCall({ timeoutSeconds: 120, memory: "512MiB" }, async request => {
  if (!request.auth) throw new HttpsError("unauthenticated", "Sign in to view private analytics.");
  if (request.auth.uid !== ANALYTICS_ADMIN_UID) throw new HttpsError("permission-denied", "You are not authorized to view this dashboard.");

  const now = Date.now();
  const dayStart = new Date(); dayStart.setHours(0, 0, 0, 0);
  const dayMs = 86400000;
  const start30 = Timestamp.fromMillis(now - 30 * dayMs);
  const start7 = Timestamp.fromMillis(now - 7 * dayMs);
  const startToday = Timestamp.fromDate(dayStart);
  const results = db.collection("results");
  const profiles = db.collection("users");
  const count = async query => (await query.count().get()).data().count || 0;

  const [registeredUsers, profileCount, totalTests, todayTests, tests7d, tests30d, validTests, recent] = await Promise.all([
    (async () => { let total = 0, token; do { const page = await getAuth().listUsers(1000, token); total += page.users.length; token = page.pageToken; } while (token); return total; })(),
    count(profiles),
    count(results),
    count(results.where("createdAt", ">=", startToday)),
    count(results.where("createdAt", ">=", start7)),
    count(results.where("createdAt", ">=", start30)),
    count(results.where("validationStatus", "==", "valid")),
    results.where("createdAt", ">=", start30).orderBy("createdAt", "desc").limit(500).get()
  ]);

  const dailyTests = await Promise.all(Array.from({ length: 30 }, async (_, index) => {
    const start = new Date(dayStart.getTime() - (29 - index) * dayMs);
    const end = new Date(start.getTime() + dayMs);
    const value = await count(results.where("createdAt", ">=", Timestamp.fromDate(start)).where("createdAt", "<", Timestamp.fromDate(end)));
    return { date: start.toISOString().slice(0, 10), tests: value };
  }));

  const sample = recent.docs.map(doc => doc.data()).filter(row => !row.failed && Number.isFinite(Number(row.wpm)));
  const average = key => sample.length ? Math.round(sample.reduce((sum, row) => sum + Number(row[key] || 0), 0) / sample.length * 10) / 10 : 0;
  return {
    generatedAt: new Date(now).toISOString(), registeredUsers, profileCount, totalTests, todayTests, tests7d, tests30d, validTests,
    averageWpm30d: average("wpm"), averageAccuracy30d: average("accuracy"), averageSampleSize: sample.length, dailyTests
  };
});
