import { gradeForResult } from '../js/result-grade.js';

let failed = 0;
const check = (condition, label) => {
  if (!condition) { failed++; console.error('FAIL', label); }
  else console.log('ok  ', label);
};

const sample = gradeForResult({ wpm: 51, accuracy: 94, consistency: 61 });
check(sample.score === 84 && sample.grade === 'A', '51 WPM / 94% accuracy / 61% consistency earns an A');
check(sample.components.speed === 85, 'speed component is normalized to a 60 WPM target');
check(sample.components.accuracy === 94 && sample.components.consistency === 61, 'accuracy and consistency are retained as percentage components');
check(gradeForResult({ wpm: 54, accuracy: 100, consistency: 80 }).grade === 'A+', 'A+ band');
check(gradeForResult({ wpm: 36, accuracy: 90, consistency: 60 }).grade === 'B+', 'B+ band');
check(gradeForResult({ wpm: 30, accuracy: 80, consistency: 50 }).grade === 'B', 'B band');
check(gradeForResult({ wpm: 0, accuracy: 100, consistency: 50 }).grade === 'C+', 'C+ band');
check(gradeForResult({ wpm: 0, accuracy: 0, consistency: 0 }).grade === 'C', 'C band');
check(gradeForResult({ wpm: 100, accuracy: 140, consistency: -10 }).score === 80, 'component scores are safely clamped');

if (failed) process.exitCode = 1;
