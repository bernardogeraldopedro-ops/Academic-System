import { getAll } from "../../data/database.js";
import { evaluateAchievements } from "../../domain/achievements.js";
import { getProgression } from "../../domain/progression.js";

export async function render(view) {
  const missions = await getAll("missions");
  const sessions = await getAll("focusSessions");
  const [profile] = await getAll("profile");
  const player = { ...profile, level: getProgression(profile?.xp || 0).level };
  const achievements = evaluateAchievements({ missions, focusSessions: sessions, profile: player });
  view.innerHTML = `
    <div class="page-heading"><div><p class="eyebrow">REGISTO DE MÉRITOS</p><h1>Conquistas</h1></div></div>
    <div class="achievement-grid">${achievements.map((achievement) => `
      <article class="panel achievement-card ${achievement.unlocked ? "unlocked" : "locked"}">
        <div class="achievement-emblem">${achievement.unlocked ? "◆" : "◇"}</div>
        <p class="eyebrow">${achievement.unlocked ? "CONQUISTA DESBLOQUEADA" : "CONQUISTA BLOQUEADA"}</p>
        <h2>${achievement.title}</h2><p>${achievement.description}</p>
      </article>`).join("")}</div>`;
}
