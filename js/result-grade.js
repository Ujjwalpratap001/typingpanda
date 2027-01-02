const clamp = (value, max = 100) => Math.min(max, Math.max(0, Number(value) || 0));

/**
 * A deliberately encouraging weighted grade for one typing session:
 * speed contributes 40%, accuracy 40%, and consistency 20%.
 * Speed reaches its full component score at 60 WPM.
 */
export function gradeForResult(result = {}) {
  const speedScore = clamp((clamp(result.wpm, 60) / 60) * 100);
  const accuracyScore = clamp(result.accuracy);
  const consistencyScore = clamp(result.consistency);
  const score = Math.round(speedScore * 0.4 + accuracyScore * 0.4 + consistencyScore * 0.2);

  const band = score >= 92 ? ['A+', 'a-plus', 'Outstanding work!']
    : score >= 82 ? ['A', 'a', 'Excellent performance!']
    : score >= 72 ? ['B+', 'b-plus', 'Great work!']
    : score >= 62 ? ['B', 'b', 'Good progress!']
    : score >= 50 ? ['C+', 'c-plus', 'Nice start!']
    : ['C', 'c', 'Keep going — every test counts!'];

  return {
    score,
    grade: band[0],
    key: band[1],
    message: band[2],
    components: {
      speed: Math.round(speedScore),
      accuracy: Math.round(accuracyScore),
      consistency: Math.round(consistencyScore)
    }
  };
}
