// Firebase wrapper. If firebase-config.js is empty, `cloud.enabled` is false and every page
// falls back to local (guest) behaviour. Nothing here ever pretends to work when unconfigured.
import { firebaseConfig } from './firebase-config.js';
import { store } from './util.js';
import { cleanUsername, normalizeUsername, validUsername } from './username.js';
import { leaderboardPeriodKeys, leaderboardScope, leaderboardEntryId, isBetterLeaderboardResult } from './leaderboard.js';
export { validUsername } from './username.js';

const V = '10.14.1';
const CDN = `https://www.gstatic.com/firebasejs/${V}/`;
let A, F, auth, db, appInstance;
const listeners = new Set();

export const cloud = {
  enabled: !!(firebaseConfig.apiKey && firebaseConfig.projectId),
  user: null, profile: null, details: null, error: null, ready: null,
  profileLoaded: false, profileError: null, verificationEmailSent: null,
  onChange(fn) { listeners.add(fn); return () => listeners.delete(fn); },
  emit() { listeners.forEach(fn => fn()); }
};
const need = () => { if (!cloud.enabled) throw new Error('Cloud features are not configured yet (see README: Firebase setup).'); if (!db) throw new Error('Cloud is still loading — try again in a moment.'); };
const needUser = () => { need(); if (!cloud.user) throw new Error('Please sign in first.'); return cloud.user.uid; };
const lower = normalizeUsername;
const ms = t => (t && t.toMillis ? t.toMillis() : t || 0);
const clean = o => JSON.parse(JSON.stringify(o));

async function loadProfile() {
  const uid = cloud.user.uid;
  const snap = await F.getDoc(F.doc(db, 'users', uid));
  cloud.profile = snap.exists() ? snap.data() : null;
  cloud.details = null;
  if (cloud.profile) { const d = await F.getDoc(F.doc(db, 'profileDetails', uid)); cloud.details = d.exists() ? d.data() : {}; }
}

async function init() {
  if (!cloud.enabled) return;
  const [appM, authM, fsM] = await Promise.all([import(CDN + 'firebase-app.js'), import(CDN + 'firebase-auth.js'), import(CDN + 'firebase-firestore.js')]);
  A = authM; F = fsM;
  appInstance = appM.initializeApp(firebaseConfig);
  auth = A.getAuth(appInstance); db = F.getFirestore(appInstance);
  await new Promise(res => {
    let first = true;
    A.onAuthStateChanged(auth, async u => {
      cloud.user = u ? { uid: u.uid, email: u.email, emailVerified: u.emailVerified, displayName: u.displayName, providers: u.providerData.map(p => p.providerId) } : null;
      cloud.profile = null;
      cloud.details = null;
      cloud.profileLoaded = false;
      cloud.profileError = null;
      if (u) {
        try { await loadProfile(); }
        catch (e) { console.error('Could not load user profile', e); cloud.error = e; cloud.profileError = e; }
      }
      cloud.profileLoaded = true;
      cloud.emit();
      if (first) { first = false; res(); }
    });
  });
}
cloud.ready = init().catch(e => { console.error('Firebase failed to load', e); cloud.error = e; cloud.enabled = false; });

// ---------------- authentication ----------------
cloud.waitForProfile = async uid => {
  if (cloud.user?.uid === uid && cloud.profileLoaded) {
    if (cloud.profileError) throw cloud.profileError;
    return cloud.profile;
  }
  await new Promise(resolve => {
    const stop = cloud.onChange(() => {
      if (cloud.user?.uid === uid && cloud.profileLoaded) { stop(); resolve(); }
    });
  });
  if (cloud.profileError) throw cloud.profileError;
  return cloud.profile;
};

cloud.reloadProfile = async () => {
  const uid = needUser();
  cloud.profileLoaded = false;
  cloud.profileError = null;
  try { await loadProfile(); }
  catch (e) { cloud.profileError = e; throw e; }
  finally { cloud.profileLoaded = true; cloud.emit(); }
  return cloud.profile;
};

cloud.checkUsername = async name => {
  need();
  const candidate = cleanUsername(name);
  if (!validUsername(candidate)) return false;
  const snap = await F.getDoc(F.doc(db, 'usernames', lower(candidate)));
  return !snap.exists() || snap.data().uid === cloud.user?.uid;
};

async function createProfile(username, displayName) {
  const uid = needUser();
  const candidate = cleanUsername(username);
  const lc = lower(candidate);
  if (!validUsername(candidate)) throw new Error('Username must be 3–20 letters, numbers or underscores.');

  await F.runTransaction(db, async tx => {
    const userRef = F.doc(db, 'users', uid);
    const nameRef = F.doc(db, 'usernames', lc);
    const [userSnap, nameSnap] = await Promise.all([tx.get(userRef), tx.get(nameRef)]);
    if (nameSnap.exists() && nameSnap.data().uid !== uid) throw new Error('That username is already taken.');

    const oldLower = userSnap.exists() ? userSnap.data().usernameLower : '';
    let oldSnap = null;
    let oldRef = null;
    if (oldLower && oldLower !== lc) {
      oldRef = F.doc(db, 'usernames', oldLower);
      oldSnap = await tx.get(oldRef);
    }

    // All transaction reads happen before writes. Reuse an existing reservation
    // owned by this UID; never attempt to overwrite another user's reservation.
    if (oldSnap?.exists() && oldSnap.data().uid === uid) tx.delete(oldRef);
    if (!nameSnap.exists()) tx.set(nameRef, { uid });

    const previous = userSnap.exists() ? userSnap.data() : {};
    tx.set(userRef, {
      username: candidate,
      usernameLower: lc,
      displayName: cleanUsername(displayName) || candidate,
      createdAt: previous.createdAt || F.serverTimestamp(),
      publicProfile: previous.publicProfile !== false,
      showActivity: previous.showActivity !== false,
      leaderboardOptOut: !!previous.leaderboardOptOut
    }, { merge: true });
  });

  cloud.profileLoaded = false;
  cloud.profileError = null;
  try { await loadProfile(); }
  catch (e) { cloud.profileError = e; throw e; }
  finally { cloud.profileLoaded = true; cloud.emit(); }
  return cloud.profile;
}
cloud.createProfile = createProfile;

cloud.signUp = async (email, pw, username, displayName) => {
  need();
  const candidate = cleanUsername(username);
  if (!validUsername(candidate)) throw new Error('Username must be 3–20 letters, numbers or underscores.');

  // An authenticated account without a profile is a recoverable partial signup.
  // Let that user finish setup instead of creating a second Auth account.
  if (cloud.user && !cloud.profile) {
    await createProfile(candidate, displayName || candidate);
    return { verificationSent: null, profileCompleted: true };
  }
  if (cloud.user && cloud.profile) throw new Error('You are already signed in.');

  if (!(await cloud.checkUsername(candidate))) throw new Error('That username is already taken.');
  const cred = await A.createUserWithEmailAndPassword(auth, email, pw);
  cloud.user = { uid: cred.user.uid, email, emailVerified: cred.user.emailVerified, displayName: cred.user.displayName, providers: ['password'] };
  cloud.profile = null;
  cloud.profileLoaded = false;
  cloud.profileError = null;
  try { await A.updateProfile(cred.user, { displayName: displayName || candidate }); } catch (e) { console.warn('Auth display name could not be updated', e); }
  await createProfile(candidate, displayName || candidate);

  cloud.verificationEmailSent = false;
  try {
    await A.sendEmailVerification(cred.user);
    cloud.verificationEmailSent = true;
  } catch (e) {
    cloud.verificationEmailSent = false;
    cloud.verificationEmailError = e;
  }
  return { verificationSent: cloud.verificationEmailSent, profileCompleted: true };
};
cloud.signIn = async (email, pw) => {
  need();
  const cred = await A.signInWithEmailAndPassword(auth, email, pw);
  await cloud.waitForProfile(cred.user.uid);
  return cred;
};
cloud.signInProvider = async name => {
  need();
  if (name !== 'google' && name !== 'github') throw new Error('This sign-in provider is not supported.');
  const provider = name === 'google' ? new A.GoogleAuthProvider() : new A.GithubAuthProvider();
  const cred = await A.signInWithPopup(auth, provider);
  await cloud.waitForProfile(cred.user.uid);
  return cred;
};
cloud.linkProvider = async name => { needUser(); await A.linkWithPopup(auth.currentUser, name === 'google' ? new A.GoogleAuthProvider() : new A.GithubAuthProvider()); cloud.user.providers = auth.currentUser.providerData.map(p => p.providerId); cloud.emit(); };
cloud.unlinkProvider = async id => { needUser(); if (auth.currentUser.providerData.length < 2) throw new Error('You need at least one sign-in method.'); await A.unlink(auth.currentUser, id); cloud.user.providers = auth.currentUser.providerData.map(p => p.providerId); cloud.emit(); };
cloud.reset = async email => { need(); await A.sendPasswordResetEmail(auth, email); };
cloud.resendVerification = async () => { needUser(); await A.sendEmailVerification(auth.currentUser); cloud.verificationEmailSent = true; return true; };
cloud.signOut = async () => { need(); await A.signOut(auth); };
cloud.changePassword = async (oldPw, newPw) => { needUser(); const u = auth.currentUser; await A.reauthenticateWithCredential(u, A.EmailAuthProvider.credential(u.email, oldPw)); await A.updatePassword(u, newPw); };
cloud.changeEmail = async (pw, email) => { needUser(); const u = auth.currentUser; await A.reauthenticateWithCredential(u, A.EmailAuthProvider.credential(u.email, pw)); await A.verifyBeforeUpdateEmail(u, email); };
cloud.errText = e => {
  const m = { 'auth/invalid-credential': 'Wrong email or password.', 'auth/user-not-found': 'No account with that email.', 'auth/wrong-password': 'Wrong email or password.', 'auth/email-already-in-use': 'That email already has an account.', 'auth/weak-password': 'Password must be at least 6 characters.', 'auth/invalid-email': 'That email address looks invalid.', 'auth/popup-closed-by-user': 'Sign-in window was closed.', 'auth/too-many-requests': 'Too many attempts. Try again later.', 'auth/network-request-failed': 'Network error. Check your connection.', 'auth/requires-recent-login': 'For safety, sign out and sign in again, then retry.', 'auth/account-exists-with-different-credential': 'This email already uses a different sign-in method.', 'permission-denied': 'Permission denied by security rules. Please retry or contact support.', 'unavailable': 'Firebase is temporarily unavailable. Check your connection and retry.', 'deadline-exceeded': 'The request timed out. Please retry.', 'failed-precondition': 'This operation needs an additional Firebase index or configuration. Please contact support.', 'resource-exhausted': 'Too many requests. Please wait and retry.' };
  return m[e.code] || e.message || 'Something went wrong.';
};

// ---------------- profile ----------------
async function setPublicProfileVisibility(uid, { publicProfile, public: isPublic }) {
  for (const collectionName of ['results', 'leaderboardEntries']) {
    const q = await F.getDocs(F.query(F.collection(db, collectionName), F.where('userId', '==', uid)));
    for (let i = 0; i < q.docs.length; i += 400) {
      const batch = F.writeBatch(db);
      q.docs.slice(i, i + 400).forEach(d => batch.update(d.ref, { publicProfile, public: isPublic }));
      await batch.commit();
    }
  }
}
cloud.updateProfile = async ({ displayName, bio, social, keyboard, publicProfile, showActivity, leaderboardOptOut }) => {
  const uid = needUser();
  const main = clean({ displayName, publicProfile, showActivity, leaderboardOptOut });
  const current = cloud.profile || {};
  const wasPublicProfile = current.publicProfile !== false;
  const willBePublicProfile = publicProfile === undefined ? wasPublicProfile : publicProfile !== false;
  const wasLeaderboardPublic = current.leaderboardOptOut !== true;
  const willBeLeaderboardPublic = leaderboardOptOut === undefined ? wasLeaderboardPublic : leaderboardOptOut !== true;

  // Update the source-of-truth first so public reads are denied immediately
  // when a user hides their profile or opts out of the leaderboard.
  await F.updateDoc(F.doc(db, 'users', uid), main);
  if (wasPublicProfile !== willBePublicProfile || wasLeaderboardPublic !== willBeLeaderboardPublic) {
    await setPublicProfileVisibility(uid, {
      publicProfile: willBePublicProfile,
      public: willBeLeaderboardPublic
    });
  }

  await F.setDoc(F.doc(db, 'profileDetails', uid), clean({ bio: (bio || '').slice(0, 300), social: social || {}, keyboard: (keyboard || '').slice(0, 80) }), { merge: true });
  await loadProfile(); cloud.emit();
};
cloud.updateAvatar = async avatar => {
  const uid = needUser();
  if (avatar != null && (typeof avatar !== 'string' || !avatar.startsWith('data:image/') || avatar.length > 100000)) throw new Error('Choose a smaller image (maximum 100 KB after compression).');
  await F.setDoc(F.doc(db, 'profileDetails', uid), { avatar: avatar || null }, { merge: true });
  await loadProfile(); cloud.emit();
};
cloud.changeUsername = async newName => {
  const uid = needUser();
  const candidate = cleanUsername(newName);
  const old = cloud.profile?.usernameLower || '';
  const lc = lower(candidate);
  if (!validUsername(candidate)) throw new Error('Username must be 3–20 letters, numbers or underscores.');

  if (lc === old) {
    await F.updateDoc(F.doc(db, 'users', uid), { username: candidate });
    await loadProfile();
    cloud.emit();
    return cloud.profile;
  }

  await F.runTransaction(db, async tx => {
    const userRef = F.doc(db, 'users', uid);
    const newRef = F.doc(db, 'usernames', lc);
    const oldRef = old ? F.doc(db, 'usernames', old) : null;
    const [newSnap, oldSnap] = await Promise.all([
      tx.get(newRef),
      oldRef ? tx.get(oldRef) : Promise.resolve(null)
    ]);
    if (newSnap.exists() && newSnap.data().uid !== uid) throw new Error('That username is already taken.');
    if (!newSnap.exists()) tx.set(newRef, { uid });
    if (oldRef && oldSnap?.exists() && oldSnap.data().uid === uid) tx.delete(oldRef);
    tx.update(userRef, { username: candidate, usernameLower: lc });
  });

  await loadProfile();
  cloud.emit();
  return cloud.profile;
};
cloud.getPublicProfile = async username => {
  need();
  const q = await F.getDocs(F.query(F.collection(db, 'users'), F.where('usernameLower', '==', lower(username)), F.limit(1)));
  if (q.empty) return null;
  const u = { uid: q.docs[0].id, ...q.docs[0].data() };
  u.createdAt = ms(u.createdAt);
  if (u.publicProfile) { try { const d = await F.getDoc(F.doc(db, 'profileDetails', u.uid)); u.details = d.exists() ? d.data() : {}; } catch { u.details = {}; } }
  return u;
};
cloud.searchUsers = async prefix => {
  need(); const p = lower(prefix);
  const q = await F.getDocs(F.query(F.collection(db, 'users'), F.where('usernameLower', '>=', p), F.where('usernameLower', '<=', p + '\uf8ff'), F.limit(8)));
  return q.docs.map(d => ({ uid: d.id, ...d.data() }));
};

// ---------------- results ----------------
cloud.saveResult = async r => {
  const uid = needUser();
  if (!cloud.profile) throw new Error('Finish creating your profile before saving results.');
  const { events, words, opts, charStats, localOwnerUid, ...rest } = r;
  const createdAt = Number(r.createdAt) || Date.now();
  const periods = leaderboardPeriodKeys(createdAt);
  const isPublic = !cloud.profile.leaderboardOptOut;
  const profileIsPublic = cloud.profile.publicProfile !== false;
  const doc = clean({
    ...rest,
    dayKey: r.dayKey || periods.dayKey,
    weekKey: r.weekKey || periods.weekKey,
    modeValueKey: String(r.modeValue),
    validationStatus: r.validationStatus === 'valid' && r.duration < 5 ? 'unranked' : r.validationStatus,
    publicProfile: profileIsPublic,
    charStats: JSON.stringify(charStats || {}),
    userId: uid,
    username: cloud.profile.username,
    public: isPublic,
    clientCreatedAt: createdAt
  });
  doc.createdAt = F.serverTimestamp();

  const resultRef = F.doc(db, 'results', r.id);
  const eventRef = F.doc(db, 'resultEvents', r.id);
  const ranked = doc.validationStatus === 'valid' && r.duration >= 5 && !(r.flags || []).length && r.funbox === 'none';
  const scopes = [
    { period: 'alltime', periodKey: 'all' },
    { period: 'daily', periodKey: doc.dayKey },
    { period: 'weekly', periodKey: doc.weekKey }
  ];
  const entries = ranked ? scopes.map(scope => ({
    ref: F.doc(db, 'leaderboardEntries', leaderboardEntryId({
      ...scope, mode: r.mode, modeValue: r.modeValue, language: r.language,
      difficulty: r.difficulty || 'normal', userId: uid
    })),
    data: {
      userId: uid, username: cloud.profile.username, resultId: r.id,
      wpm: Number(r.wpm) || 0, accuracy: Number(r.accuracy) || 0,
      createdAt, mode: r.mode, modeValue: r.modeValue, modeValueKey: String(r.modeValue), language: r.language,
      difficulty: r.difficulty || 'normal', punctuation: !!r.punctuation, numbers: !!r.numbers,
      validationStatus: 'valid', public: isPublic, publicProfile: profileIsPublic,
      period: scope.period, periodKey: scope.periodKey
    }
  })) : [];

  // Save result, events and the per-user best entries atomically. A retry with
  // the same result ID cannot create duplicate history or overwrite a better PB.
  await F.runTransaction(db, async tx => {
    const [storedResult, storedEvents, previous] = await Promise.all([
      tx.get(resultRef),
      tx.get(eventRef),
      Promise.all(entries.map(entry => tx.get(entry.ref)))
    ]);
    if (storedResult.exists() && storedResult.data().userId !== uid) throw new Error('This result ID belongs to another account.');
    if (storedResult.exists() && (storedResult.data().wpm !== doc.wpm || storedResult.data().modeValueKey !== doc.modeValueKey)) {
      throw new Error('This result ID is already in use.');
    }
    // Do not rewrite existing documents on retry; Firestore rules restrict
    // result updates to privacy metadata and personal tags.
    if (!storedResult.exists()) tx.set(resultRef, doc);
    if (!storedEvents.exists()) tx.set(eventRef, { userId: uid, data: JSON.stringify({ events, words, opts, endT: r.endT }) });
    entries.forEach((entry, i) => {
      if (!previous[i].exists() || isBetterLeaderboardResult(entry.data, previous[i].data())) {
        tx.set(entry.ref, entry.data);
      }
    });
  });
};
const fromDoc = d => { const x = { ...d.data(), id: d.id }; x.createdAt = ms(x.createdAt) || x.clientCreatedAt; try { x.charStats = JSON.parse(x.charStats || '{}'); } catch { x.charStats = {}; } return x; };

cloud.refreshLeaderboardEntries = async () => {
  const uid = needUser();
  const profileIsPublic = cloud.profile?.publicProfile !== false;
  const resultsRef = F.collection(db, 'results');
  const resultDocs = [];
  let page = await F.getDocs(F.query(resultsRef, F.where('userId', '==', uid), F.orderBy('createdAt', 'desc'), F.limit(500)));
  while (page.docs.length) {
    resultDocs.push(...page.docs);
    if (page.docs.length < 500) break;
    page = await F.getDocs(F.query(resultsRef, F.where('userId', '==', uid), F.orderBy('createdAt', 'desc'), F.startAfter(page.docs[page.docs.length - 1]), F.limit(500)));
  }

  const nowKeys = leaderboardPeriodKeys(Date.now());
  const desired = new Map();
  const resultPatches = [];
  for (const snap of resultDocs) {
    const raw = snap.data();
    const r = fromDoc(snap);
    const keys = leaderboardPeriodKeys(r.createdAt || r.clientCreatedAt);
    const patch = {};
    if (raw.modeValueKey !== String(raw.modeValue)) patch.modeValueKey = String(raw.modeValue);
    if (raw.publicProfile !== profileIsPublic) patch.publicProfile = profileIsPublic;
    if (raw.dayKey !== keys.dayKey) patch.dayKey = keys.dayKey;
    if (raw.weekKey !== keys.weekKey) patch.weekKey = keys.weekKey;
    if (Object.keys(patch).length) resultPatches.push({ ref: snap.ref, patch });

    if (r.validationStatus !== 'valid' || r.duration < 5 || r.failed) continue;
    const scopes = [{ period: 'alltime', periodKey: 'all' }];
    if (keys.dayKey === nowKeys.dayKey) scopes.push({ period: 'daily', periodKey: keys.dayKey });
    if (keys.weekKey === nowKeys.weekKey) scopes.push({ period: 'weekly', periodKey: keys.weekKey });
    for (const scope of scopes) {
      const data = {
        userId: uid, username: cloud.profile?.username || r.username || 'user',
        resultId: r.id, wpm: Number(r.wpm) || 0, accuracy: Number(r.accuracy) || 0,
        createdAt: r.createdAt, mode: r.mode, modeValue: r.modeValue, modeValueKey: String(r.modeValue),
        language: r.language, difficulty: r.difficulty || 'normal',
        punctuation: !!r.punctuation, numbers: !!r.numbers,
        validationStatus: 'valid', public: r.public === true,
        publicProfile: profileIsPublic, period: scope.period, periodKey: scope.periodKey
      };
      const id = leaderboardEntryId({
        ...scope, mode: r.mode, modeValue: r.modeValue,
        language: r.language, difficulty: data.difficulty, userId: uid
      });
      const previous = desired.get(id);
      if (!previous || isBetterLeaderboardResult(data, previous.data)) desired.set(id, { id, data });
    }
  }

  for (let i = 0; i < resultPatches.length; i += 400) {
    const batch = F.writeBatch(db);
    resultPatches.slice(i, i + 400).forEach(x => batch.update(x.ref, x.patch));
    await batch.commit();
  }

  const currentSnap = await F.getDocs(F.query(F.collection(db, 'leaderboardEntries'), F.where('userId', '==', uid)));
  const existing = new Map(currentSnap.docs.map(d => [d.id, d]));
  const operations = [];
  for (const [id, entry] of desired) {
    const old = existing.get(id);
    const same = old && ['resultId','wpm','accuracy','username','public','publicProfile','period','periodKey'].every(k => old.data()[k] === entry.data[k]);
    if (!same) operations.push({ type: 'set', ref: F.doc(db, 'leaderboardEntries', id), data: entry.data });
    existing.delete(id);
  }
  for (const d of existing.values()) operations.push({ type: 'delete', ref: d.ref });
  for (let i = 0; i < operations.length; i += 400) {
    const batch = F.writeBatch(db);
    operations.slice(i, i + 400).forEach(op => op.type === 'delete' ? batch.delete(op.ref) : batch.set(op.ref, op.data));
    await batch.commit();
  }
  return { resultsScanned: resultDocs.length, entriesSynced: desired.size };
};
cloud.getResults = async (n = Infinity) => {
  const uid = needUser();
  const cap = n === Infinity ? Infinity : Math.max(0, Number(n) || 0);
  if (cap === 0) return [];
  const collection = F.collection(db, 'results');
  const results = [];
  let cursor = null;
  while (results.length < cap) {
    const pageSize = Math.min(500, cap - results.length);
    const constraints = [
      F.where('userId', '==', uid),
      F.orderBy('createdAt', 'desc'),
      ...(cursor ? [F.startAfter(cursor)] : []),
      F.limit(pageSize)
    ];
    const page = await F.getDocs(F.query(collection, ...constraints));
    results.push(...page.docs.map(fromDoc));
    if (page.docs.length < pageSize) break;
    cursor = page.docs[page.docs.length - 1];
  }
  return results;
};
cloud.getResultEvents = async id => { need(); const d = await F.getDoc(F.doc(db, 'resultEvents', id)); return d.exists() ? JSON.parse(d.data().data) : null; };
cloud.deleteResult = async id => {
  needUser();
  const ref = F.doc(db, 'results', id);
  const snap = await F.getDoc(ref);
  await F.deleteDoc(ref);
  try { await F.deleteDoc(F.doc(db, 'resultEvents', id)); } catch { /* optional event payload */ }
  if (snap.exists() && snap.data().validationStatus === 'valid') await cloud.refreshLeaderboardEntries();
};
cloud.setTags = async (id, tags) => { needUser(); await F.updateDoc(F.doc(db, 'results', id), { tags: tags.slice(0, 8) }); };
cloud.getUserPublicResults = async uid => {
  need();
  const q = await F.getDocs(F.query(
    F.collection(db, 'results'),
    F.where('userId', '==', uid),
    F.where('public', '==', true),
    F.where('publicProfile', '==', true),
    F.orderBy('createdAt', 'desc'),
    F.limit(500)
  ));
  return q.docs.map(fromDoc);
};

// ---------------- leaderboards (server-side filtering; best result per user) ----------------
cloud.getLeaderboard = async ({ period, mode, value, language, difficulty = 'any', friendsOnly = false, limit = 100 }) => {
  need();
  const C = F.collection(db, 'leaderboardEntries');
  const scope = leaderboardScope(period);
  const modeValue = isNaN(value) ? value : Number(value);
  const difficulties = difficulty && difficulty !== 'any' ? [difficulty] : ['normal', 'expert', 'master'];
  let friendChunks = [null];
  if (friendsOnly) {
    const uid = needUser();
    const ids = [...new Set([...(await cloud.getFriends()).friends.map(f => f.uid), uid])];
    friendChunks = [];
    for (let i = 0; i < ids.length; i += 30) friendChunks.push(ids.slice(i, i + 30));
    if (!friendChunks.length) return [];
  }

  // Each difficulty has one best entry per user. Fetching the top N from each
  // difficulty is sufficient to calculate the global top N for "Any" without
  // one user's repeat results crowding out other users.
  const tasks = [];
  for (const diff of difficulties) for (const users of friendChunks) {
    const filters = [
      F.where('validationStatus', '==', 'valid'),
      F.where('public', '==', true),
      F.where('publicProfile', '==', true),
      F.where('period', '==', scope.period),
      F.where('periodKey', '==', scope.periodKey),
      F.where('mode', '==', mode),
      F.where('modeValue', '==', modeValue),
      F.where('language', '==', language),
      F.where('difficulty', '==', diff)
    ];
    if (users) filters.unshift(F.where('userId', 'in', users));
    tasks.push(F.getDocs(F.query(C, ...filters, F.orderBy('wpm', 'desc'), F.limit(users ? 30 : limit))));
  }
  const snapshots = await Promise.all(tasks);
  const bestByUser = new Map();
  for (const snap of snapshots) for (const d of snap.docs) {
    const entry = { ...d.data(), id: d.data().resultId };
    entry.createdAt = ms(entry.createdAt);
    const old = bestByUser.get(entry.userId);
    if (!old || isBetterLeaderboardResult(entry, old)) bestByUser.set(entry.userId, entry);
  }
  const top = [...bestByUser.values()]
    .sort((a, b) => b.wpm - a.wpm || b.accuracy - a.accuracy || b.createdAt - a.createdAt)
    .slice(0, limit);
  return attachLeaderboardAvatars(top);
};

async function attachLeaderboardAvatars(rows) {
  const ids = [...new Set(rows.map(row => row.userId).filter(Boolean))];
  const avatars = new Map();
  for (let i = 0; i < ids.length; i += 30) {
    const chunk = ids.slice(i, i + 30);
    try {
      const snap = await F.getDocs(F.query(
        F.collection(db, 'profileDetails'),
        F.where(F.documentId(), 'in', chunk)
      ));
      snap.docs.forEach(doc => avatars.set(doc.id, doc.data().avatar || null));
    } catch (error) {
      console.warn('Leaderboard avatars could not be loaded', error);
    }
  }
  return rows.map(row => ({ ...row, avatar: avatars.get(row.userId) || null }));
}

cloud.backfillActivityStats = async () => {
  needUser();
  const functionsModule = await import(CDN + 'firebase-functions.js');
  const functions = functionsModule.getFunctions(appInstance);
  const rebuild = functionsModule.httpsCallable(functions, 'backfillMyActivityStats');
  return (await rebuild()).data;
};

cloud.getActivityLeaderboard = async ({ period = 'alltime', category = 'active', limit = 100 } = {}) => {
  need();
  // A signed-in viewer can ask the callable to backfill their own older
  // sessions. Public viewers can still read the already-built public boards.
  if (cloud.user) await cloud.backfillActivityStats();
  const typed = category === 'typed';
  const collectionName = period === 'daily' ? 'leaderboardDailyStats' : 'leaderboardStats';
  const filters = [
    F.where('public', '==', true),
    F.where('publicProfile', '==', true)
  ];
  if (period === 'daily') filters.push(F.where('dayKey', '==', leaderboardPeriodKeys(Date.now()).dayKey));
  const order = typed
    ? [['wordsTyped', 'desc'], ['charactersTyped', 'desc'], ['keystrokes', 'desc'], ['activeSessions', 'desc'], ['userId', 'asc']]
    : [['activeSeconds', 'desc'], ['activeDays', 'desc'], ['activeSessions', 'desc'], ['userId', 'asc']];
  const sort = order.map(([field, direction]) => F.orderBy(field, direction));
  const snap = await F.getDocs(F.query(
    F.collection(db, collectionName),
    ...filters,
    ...sort,
    F.limit(Math.max(1, Math.min(500, Number(limit) || 100)))
  ));
  const rows = snap.docs
    .map(d => ({ ...d.data(), id: d.data().userId || d.id }))
    .filter(row => Number(row.activeSessions) > 0);
  return attachLeaderboardAvatars(rows);
};

// ---------------- friends ----------------
const pair = (a, b) => [a, b].sort().join('_');
cloud.getFriends = async () => {
  const uid = needUser();
  const q = await F.getDocs(F.query(F.collection(db, 'friends'), F.where('users', 'array-contains', uid)));
  const out = { friends: [], incoming: [], outgoing: [], blocked: [] };
  const rows = q.docs.map(d => ({ id: d.id, ...d.data() }));
  const others = await Promise.all(rows.map(async r => { const o = r.users.find(x => x !== uid); const s = await F.getDoc(F.doc(db, 'users', o)); return { uid: o, ...(s.exists() ? s.data() : { username: 'unknown' }) }; }));
  rows.forEach((r, i) => {
    const item = { ...others[i], connectionId: r.id, status: r.status };
    if (r.status === 'accepted') out.friends.push(item);
    else if (r.status === 'pending') (r.receiverId === uid ? out.incoming : out.outgoing).push(item);
    else if (r.status === 'blocked' && r.blockerId === uid) out.blocked.push(item);
  });
  return out;
};
async function notifyUser(toUid, n) { await F.addDoc(F.collection(db, 'notifications'), { userId: toUid, fromId: cloud.user.uid, isRead: false, createdAt: F.serverTimestamp(), ...n }); }
cloud.sendFriendRequest = async username => {
  const uid = needUser();
  const target = await cloud.getPublicProfile(username);
  if (!target) throw new Error('No user with that username.');
  if (target.uid === uid) throw new Error("You can't add yourself.");
  const users = [uid, target.uid].sort();
  const ref = F.doc(db, 'friends', users.join('_'));

  // A transaction closes the check-then-write race, including simultaneous
  // requests from both sides of the same pair.
  await F.runTransaction(db, async tx => {
    const existing = await tx.get(ref);
    if (existing.exists()) {
      const data = existing.data();
      if (data.status === 'accepted') throw new Error('Already friends.');
      if (data.status === 'pending' && data.senderId === uid) throw new Error('A request is already pending.');
      if (data.status === 'pending') throw new Error('You already have an incoming request. Accept it from Requests.');
      throw new Error('This connection is not available.');
    }
    tx.set(ref, {
      users, senderId: uid, receiverId: target.uid, status: 'pending',
      createdAt: F.serverTimestamp(), updatedAt: F.serverTimestamp()
    });
  });

  try { await notifyUser(target.uid, { type: 'friend-request', title: 'New friend request', message: `${cloud.profile.username} wants to be your friend.`, link: '/friends' }); } catch { /* optional */ }
};
cloud.respondFriend = async (id, accept) => {
  const uid = needUser();
  const ref = F.doc(db, 'friends', id);
  const request = await F.runTransaction(db, async tx => {
    const snap = await tx.get(ref);
    if (!snap.exists()) throw new Error('This friend request no longer exists.');
    const data = snap.data();
    if (data.status !== 'pending' || !data.users?.includes(uid)) throw new Error('This friend request is no longer available.');
    if (accept) {
      if (data.receiverId !== uid) throw new Error('Only the recipient can accept this request.');
      tx.update(ref, { status: 'accepted', updatedAt: F.serverTimestamp() });
    } else {
      tx.delete(ref);
    }
    return data;
  });
  if (accept) {
    try { await notifyUser(request.senderId, { type: 'friend-accepted', title: 'Friend request accepted', message: `${cloud.profile.username} accepted your request.`, link: '/friends' }); } catch { /* optional */ }
  }
};
cloud.removeConnection = async id => {
  const uid = needUser();
  const ref = F.doc(db, 'friends', id);
  const snap = await F.getDoc(ref);
  if (!snap.exists()) return;
  const data = snap.data();
  if (!data.users?.includes(uid) || (data.status === 'blocked' && data.blockerId !== uid)) {
    throw new Error('You cannot remove this connection.');
  }
  await F.deleteDoc(ref);
};
cloud.block = async otherUid => {
  const uid = needUser();
  if (!otherUid || otherUid === uid) throw new Error('Choose another user to block.');
  const users = [uid, otherUid].sort();
  const ref = F.doc(db, 'friends', users.join('_'));
  await F.runTransaction(db, async tx => {
    const snap = await tx.get(ref);
    if (snap.exists() && snap.data().status === 'blocked' && snap.data().blockerId !== uid) {
      throw new Error('This user has already blocked you.');
    }
    if (snap.exists()) {
      tx.update(ref, { status: 'blocked', blockerId: uid, updatedAt: F.serverTimestamp() });
    } else {
      tx.set(ref, { users, blockerId: uid, status: 'blocked', createdAt: F.serverTimestamp(), updatedAt: F.serverTimestamp() });
    }
  });
};

// ---------------- notifications ----------------
cloud.getNotifications = async () => {
  const uid = needUser();
  const q = await F.getDocs(F.query(F.collection(db, 'notifications'), F.where('userId', '==', uid), F.orderBy('createdAt', 'desc'), F.limit(30)));
  return q.docs.map(d => ({ id: d.id, ...d.data(), createdAt: ms(d.data().createdAt), cloud: true }));
};
cloud.markRead = async ids => { needUser(); await Promise.all(ids.map(id => F.updateDoc(F.doc(db, 'notifications', id), { isRead: true }))); };

// ---------------- settings / presets / saved texts / lesson progress ----------------
cloud.saveBlob = async blob => { const uid = needUser(); await F.setDoc(F.doc(db, 'userSettings', uid), { blob: JSON.stringify(blob), updatedAt: F.serverTimestamp() }); };
cloud.loadBlob = async () => { const uid = needUser(); const d = await F.getDoc(F.doc(db, 'userSettings', uid)); return d.exists() ? JSON.parse(d.data().blob) : null; };

// ---------------- quotes & reports ----------------
cloud.loadApprovedQuotes = async () => {
  need();
  const q = await F.getDocs(F.query(F.collection(db, 'quotes'), F.where('approvalStatus', '==', 'approved'), F.limit(300)));
  store.set('extraQuotes', q.docs.map(d => ({ id: 'c_' + d.id, ...d.data(), tags: d.data().tags || [] })));
};
cloud.submitQuote = async ({ text, author, source }) => { const uid = needUser(); await F.addDoc(F.collection(db, 'quoteSubmissions'), { text, author, source, userId: uid, language: 'english', approvalStatus: 'pending', createdAt: F.serverTimestamp() }); };
cloud.rateQuote = async (quoteId, rating) => { const uid = needUser(); await F.setDoc(F.doc(db, 'quoteRatings', quoteId + '_' + uid), { quoteId, userId: uid, rating, createdAt: F.serverTimestamp() }); };
cloud.report = async (kind, targetId, reason) => { const uid = needUser(); await F.addDoc(F.collection(db, 'reports'), { kind, targetId, reason: reason.slice(0, 500), userId: uid, createdAt: F.serverTimestamp() }); };

// ---------------- platform statistics (real aggregates only) ----------------
cloud.platformStats = async () => {
  need();
  const q = F.query(F.collection(db, 'results'), F.where('public', '==', true));
  const agg = await F.getAggregateFromServer(q, { tests: F.count(), time: F.sum('duration'), words: F.sum('wordsDone') });
  const users = await F.getCountFromServer(F.collection(db, 'users'));
  const d = agg.data();
  return { tests: d.tests, time: d.time, words: d.words, users: users.data().count };
};

// ---------------- account data ----------------
cloud.exportAll = async () => {
  const uid = needUser();
  return { profile: cloud.profile && { ...cloud.profile, createdAt: ms(cloud.profile.createdAt) }, details: cloud.details, settings: await cloud.loadBlob(), results: await cloud.getResults(), friends: await cloud.getFriends() };
};
cloud.deleteAccount = async () => {
  const uid = needUser();

  // Remove the public identity and release its username first. Firebase Auth
  // is deliberately last so a failed cleanup never leaves a public profile.
  await F.runTransaction(db, async tx => {
    const userRef = F.doc(db, 'users', uid);
    const userSnap = await tx.get(userRef);
    const usernameLower = userSnap.exists() ? userSnap.data().usernameLower : '';
    let usernameRef = null, usernameSnap = null;
    if (usernameLower) {
      usernameRef = F.doc(db, 'usernames', usernameLower);
      usernameSnap = await tx.get(usernameRef);
    }
    if (usernameSnap?.exists() && usernameSnap.data().uid === uid) tx.delete(usernameRef);
    if (userSnap.exists()) tx.delete(userRef);
  });

  const del = async col => {
    const q = await F.getDocs(F.query(F.collection(db, col), F.where('userId', '==', uid)));
    await Promise.all(q.docs.map(async d => {
      try { await F.deleteDoc(d.ref); } catch (e) { console.warn('Account cleanup skipped', col, d.id, e); }
    }));
  };
  await Promise.all(['results', 'resultEvents', 'notifications', 'leaderboardEntries'].map(del));

  const fr = await F.getDocs(F.query(F.collection(db, 'friends'), F.where('users', 'array-contains', uid)));
  await Promise.all(fr.docs.map(async d => {
    try { await F.deleteDoc(d.ref); } catch (e) { console.warn('Friend cleanup skipped', d.id, e); }
  }));
  for (const [c, id] of [['userSettings', uid], ['profileDetails', uid]]) {
    try { await F.deleteDoc(F.doc(db, c, id)); } catch { /* already removed or not present */ }
  }
  await A.deleteUser(auth.currentUser);
};
cloud.resetRecords = async () => {
  const uid = needUser();
  const q = await F.getDocs(F.query(F.collection(db, 'results'), F.where('userId', '==', uid)));
  await Promise.all(q.docs.map(d => F.updateDoc(d.ref, { personalBest: false })));
};
