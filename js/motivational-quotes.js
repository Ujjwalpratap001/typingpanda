// Short, original reminders shown beneath the typing practice area.
export const MOTIVATIONAL_QUOTES = Object.freeze([
  "Every keystroke is practice; every session is progress.",
  "Accuracy builds the foundation. Speed grows on top of it.",
  "Small improvements, repeated daily, create remarkable results.",
  "A steady rhythm will take you further than a rushed sprint.",
  "Your next personal best begins with the next keystroke.",
  "Consistency turns practice into confidence.",
  "Mistakes are feedback. Use them to grow stronger.",
  "Do not compare your first steps with someone else's finish line.",
  "Slow down enough to get it right; speed will follow.",
  "One focused session today is a gift to your future self.",
  "Keep showing up. Skill is built one session at a time.",
  "Relax your hands, trust your rhythm, and keep moving.",
  "Progress is not perfection; it is persistence.",
  "Make today's practice a little better than yesterday's.",
  "You do not need to be the fastest. You just need to keep improving."
]);

export function pickMotivationalQuote(previousQuote = "", random = Math.random) {
  const options = MOTIVATIONAL_QUOTES.filter(quote => quote !== previousQuote);
  if (!options.length) return MOTIVATIONAL_QUOTES[0] || "";

  const sample = Number(random());
  const bounded = Number.isFinite(sample) ? Math.min(1 - Number.EPSILON, Math.max(0, sample)) : 0;
  return options[Math.floor(bounded * options.length)];
}
