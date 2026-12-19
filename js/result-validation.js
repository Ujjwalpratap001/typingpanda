export function validateResult(r) {
  const flags = [];
  if (!(r.duration >= 1)) flags.push('too-short');
  if (r.wpm > 350 || r.rawWpm > 400) flags.push('impossible-speed');
  if (r.accuracy < 0 || r.accuracy > 100) flags.push('bad-accuracy');
  if (r.typedChars / Math.max(r.duration, 1) > 40) flags.push('too-many-chars');
  if (r.focusLoss > 0) flags.push('focus-lost');
  const ev = r.events || [];
  if (ev.length < r.correctKeys) flags.push('missing-events');
  if (ev.length > 25) {
    const gaps = [];
    for (let i = 1; i < ev.length; i++) gaps.push(ev[i][0] - ev[i - 1][0]);
    const m = gaps.reduce((a, b) => a + b, 0) / gaps.length;
    const sd = Math.sqrt(gaps.reduce((a, b) => a + (b - m) ** 2, 0) / gaps.length);
    if (sd < 2) flags.push('robotic-timing');
  }

  // Firestore permits ranked results only at five seconds or longer.
  // Keep short tests locally, but mark them unranked so they never jam uploads.
  let status = 'valid';
  if (r.funbox !== 'none') status = 'experimental';
  else if (r.mode === 'zen' || r.mode === 'custom' || r.duration < 5) status = 'unranked';
  else if (flags.length) status = 'flagged';
  return { status, flags };
}

export function isPermissionDenied(error) {
  return error?.code === 'permission-denied' || error?.code === 'firestore/permission-denied';
}
