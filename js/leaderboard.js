const pad2 = n => String(n).padStart(2, '0');
const asDate = value => {
  const d = value instanceof Date ? new Date(value) : new Date(Number(value));
  return Number.isNaN(d.getTime()) ? new Date() : d;
};
const dateKey = d => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;

export function leaderboardPeriodKeys(value = Date.now()) {
  const d = asDate(value);
  const start = new Date(d);
  start.setHours(0, 0, 0, 0);
  start.setDate(start.getDate() - ((start.getDay() + 6) % 7));
  return { dayKey: dateKey(d), weekKey: dateKey(start) };
}

export function leaderboardScope(period, now = Date.now()) {
  const keys = leaderboardPeriodKeys(now);
  if (period === 'daily') return { period: 'daily', periodKey: keys.dayKey };
  if (period === 'weekly') return { period: 'weekly', periodKey: keys.weekKey };
  return { period: 'alltime', periodKey: 'all' };
}

export function leaderboardEntryId({ period, periodKey, mode, modeValue, language, difficulty, userId }) {
  return [period, periodKey, mode, modeValue, language, difficulty, userId]
    .map(value => encodeURIComponent(String(value)))
    .join('~');
}

export function isBetterLeaderboardResult(candidate, previous) {
  if (!previous) return true;
  const wpm = Number(candidate.wpm) || 0;
  const oldWpm = Number(previous.wpm) || 0;
  if (wpm !== oldWpm) return wpm > oldWpm;
  const accuracy = Number(candidate.accuracy) || 0;
  const oldAccuracy = Number(previous.accuracy) || 0;
  if (accuracy !== oldAccuracy) return accuracy > oldAccuracy;
  return (Number(candidate.createdAt) || 0) > (Number(previous.createdAt) || 0);
}
