export function getProgression(totalXp) {
  const xp = Math.max(0, Number(totalXp) || 0);
  const level = Math.floor(xp / 300) + 1;
  const current = xp % 300;
  const rank = level >= 20 ? "S" : level >= 12 ? "A" : level >= 8 ? "B" :
    level >= 5 ? "C" : level >= 3 ? "D" : "E";
  return { xp, level, current, next: 300, rank };
}
