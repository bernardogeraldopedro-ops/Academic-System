export function evaluateAchievements({ missions, focusSessions, profile }) {
  const completed = missions.filter((mission) => mission.done).length;
  const focusMinutes = focusSessions.reduce((sum, session) => sum + (Number(session.minutes) || 0), 0);
  return [
    { id: "first-step", title: "Primeiro passo", description: "Concluir a primeira missão.", unlocked: completed >= 1 },
    { id: "hunter", title: "Caçador activo", description: "Concluir 10 missões.", unlocked: completed >= 10 },
    { id: "focused", title: "Estado de foco", description: "Acumular 60 minutos de estudo.", unlocked: focusMinutes >= 60 },
    { id: "veteran", title: "Veterano", description: "Atingir o nível 5.", unlocked: profile.level >= 5 }
  ];
}
