"use strict";

const MAX_ACTIVE_GAP_MS = 2000;

function isRankableResult(result) {
  return !!result
    && result.validationStatus === "valid"
    && Number(result.duration) >= 5
    && !result.failed
    && result.funbox === "none"
    && Array.isArray(result.flags)
    && result.flags.length === 0
    && ["time", "words", "quote"].includes(result.mode);
}

function decodeEventPayload(payload) {
  if (typeof payload === "string") {
    try { return JSON.parse(payload); } catch { return null; }
  }
  return payload && typeof payload === "object" ? payload : null;
}

function calculateActiveSeconds(payload, durationSeconds) {
  const decoded = decodeEventPayload(payload);
  const events = Array.isArray(decoded) ? decoded : decoded && decoded.events;
  if (!Array.isArray(events)) return 0;

  const maxDurationMs = Math.max(0, Number(durationSeconds) || 0) * 1000;
  const times = events
    .map(event => Array.isArray(event) ? Number(event[0]) : Number(event && event.t))
    .filter(time => Number.isFinite(time) && time >= 0 && time <= maxDurationMs)
    .sort((a, b) => a - b);

  let activeMs = 0;
  for (let i = 1; i < times.length; i++) {
    const gap = times[i] - times[i - 1];
    if (gap > 0 && gap <= MAX_ACTIVE_GAP_MS) activeMs += gap;
  }
  return Math.round(Math.min(activeMs, maxDurationMs) / 100) / 10;
}

function calculateSessionMetrics(result, eventPayload) {
  if (!isRankableResult(result)) return null;
  const nonNegative = value => Math.max(0, Math.floor(Number(value) || 0));
  const keysFromCounts = nonNegative(result.correctKeys) + nonNegative(result.wrongKeys);
  const decoded = decodeEventPayload(eventPayload);
  const eventCount = decoded && Array.isArray(decoded.events) ? decoded.events.length : 0;
  return {
    activeSeconds: calculateActiveSeconds(eventPayload, result.duration),
    wordsTyped: nonNegative(result.wordsDone),
    charactersTyped: nonNegative(result.typedChars),
    keystrokes: keysFromCounts || eventCount
  };
}

function normalizeDayKey(value, fallbackTimestamp) {
  if (typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value)) {
    const date = new Date(value + "T00:00:00.000Z");
    if (!Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value) return value;
  }
  const fallback = fallbackTimestamp && typeof fallbackTimestamp.toMillis === "function"
    ? fallbackTimestamp.toMillis()
    : fallbackTimestamp instanceof Date ? fallbackTimestamp.getTime()
      : Number(fallbackTimestamp);
  const timestamp = Number.isFinite(fallback) && fallback > 0 ? fallback : Date.now();
  return new Date(timestamp).toISOString().slice(0, 10);
}

module.exports = {
  MAX_ACTIVE_GAP_MS,
  isRankableResult,
  calculateActiveSeconds,
  calculateSessionMetrics,
  normalizeDayKey
};
