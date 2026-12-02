import { getAll, getPhysicalDailyGoal } from "../../data/database.js";
import { getProgression } from "../../domain/progression.js";
import { calculateDailyPhysicalProgress } from "../../domain/physical-sessions.js";
import { isActivityOverdue } from "../../domain/activities.js";
import {
  escapeHtml,
  getLocalDateString,
  getProfileAvatarContent,
  refreshHeader
} from "../utils.js";

export function getAreaSummary(activities, physicalSessions, goalMinutes, date) {
  const grouped = Object.fromEntries(
    ["academic", "personal", "recovery"].map((category) => [
      category,
      activities.filter((activity) => activity.category === category)
    ])
  );
  const countPending = (items) => items.filter((item) =>
    item.status === "planned" || item.status === "in_progress"
  ).length;

  return {
    academic: {
      pending: countPending(grouped.academic),
      completed: grouped.academic.filter((item) => item.status === "completed").length,
      overdue: grouped.academic.filter((item) => isActivityOverdue(item, date)).length
    },
    physical: calculateDailyPhysicalProgress(physicalSessions, date, goalMinutes),
    personal: {
      pending: countPending(grouped.personal),
      completed: grouped.personal.filter((item) => item.status === "completed").length
    },
    recovery: { count: grouped.recovery.length }
  };
}

export async function render(view) {
  await refreshHeader();
  const [profiles, missions, focusSessions, activities, physicalSessions, goalMinutes] = await Promise.all([
    getAll("profile"),
    getAll("missions"),
    getAll("focusSessions"),
    getAll("activities"),
    getAll("physicalSessions"),
    getPhysicalDailyGoal()
  ]);
  const [profile] = profiles;
  const progress = getProgression(profile?.xp || 0);
  const completed = missions.filter((mission) => mission.done).length;
  const focusMinutes = focusSessions.reduce((sum, session) => sum + (Number(session.minutes) || 0), 0);
  const recent = missions.filter((mission) => !mission.done).slice(0, 5);
  const today = getLocalDateString();
  const areas = getAreaSummary(activities, physicalSessions, goalMinutes, today);

  view.innerHTML = `
    <div class="page-heading">
      <div><p class="eyebrow">CENTRO DE CONTROLO</p><h1>Bom dia, ${escapeHtml(profile?.name || "Caçador")}.</h1></div>
      <div class="rank-badge dashboard-avatar" aria-label="Fotografia de perfil e patente ${progress.rank}">
        <div class="user-avatar-content">${getProfileAvatarContent(profile)}</div>
        <span class="avatar-rank-indicator" title="Patente ${progress.rank}">${progress.rank}</span>
      </div>
    </div>
    <div class="dashboard-grid">
      <section class="panel hero-panel">
        <div class="system-online"><i></i> SISTEMA ACADÉMICO ONLINE</div>
        <h2>Continua a evolução</h2>
        <p>${escapeHtml(profile?.name || "Caçador")}, concluíste ${completed} ${completed === 1 ? "missão" : "missões"}.</p>
        <div class="xp-header"><b>NÍVEL ${progress.level}</b><span>${progress.current} / ${progress.next} XP</span></div>
        <div class="bar"><div class="fill" style="width:${progress.current / progress.next * 100}%"></div></div>
      </section>
      <section class="panel">
        <p class="eyebrow">ESTADO ACTUAL</p>
        <div class="stats-grid">
          <div class="stat"><b>${progress.xp}</b><span>XP total</span></div>
          <div class="stat"><b>${completed}</b><span>Missões</span></div>
          <div class="stat"><b>${missions.length - completed}</b><span>Pendentes</span></div>
          <div class="stat"><b>${focusMinutes}</b><span>Minutos foco</span></div>
        </div>
      </section>
    </div>
    <div class="section-heading"><div><p class="eyebrow">VISÃO GERAL</p><h2>Áreas de desenvolvimento</h2></div></div>
    <div class="area-dashboard-grid">
      <section class="panel area-dashboard-card">
        <div class="panel-heading"><div><p class="eyebrow">ACADÉMICA</p><h2>Estudos</h2></div><a class="button-link" href="#academy">Abrir</a></div>
        <div class="area-stat-pair"><span><b>${areas.academic.pending}</b> pendentes</span>
          <span><b>${areas.academic.completed}</b> concluídas</span></div>
        <p class="area-warning">${areas.academic.overdue} atrasadas</p>
      </section>
      <section class="panel area-dashboard-card">
        <div class="panel-heading"><div><p class="eyebrow">FÍSICA</p><h2>Hoje · ${escapeHtml(today)}</h2></div><a class="button-link" href="#physical">Abrir</a></div>
        <div class="area-stat-pair"><span><b>${areas.physical.totalMinutes}</b> min realizados</span>
          <span><b>${areas.physical.goalMinutes}</b> min de meta</span></div>
        <div class="bar area-progress"><div class="fill" style="width:${areas.physical.progressPercent}%"></div></div>
        <small>${areas.physical.goalReached ? "Meta atingida" : `${areas.physical.progressPercent}% da meta`}</small>
      </section>
      <section class="panel area-dashboard-card">
        <div class="panel-heading"><div><p class="eyebrow">PESSOAL</p><h2>Desenvolvimento</h2></div><a class="button-link" href="#activities">Abrir</a></div>
        <div class="area-stat-pair"><span><b>${areas.personal.pending}</b> pendentes</span>
          <span><b>${areas.personal.completed}</b> concluídas</span></div>
      </section>
      <section class="panel area-dashboard-card">
        <div class="panel-heading"><div><p class="eyebrow">RECUPERAÇÃO</p><h2>Descanso opcional</h2></div><a class="button-link" href="#activities">Abrir</a></div>
        <p class="area-recovery-count">${areas.recovery.count} ${areas.recovery.count === 1 ? "actividade registada" : "actividades registadas"}</p>
        <small>Sem penalizações ou metas obrigatórias.</small>
      </section>
    </div>
    <section class="panel">
      <div class="panel-heading"><div><p class="eyebrow">MISSÕES ACTIVAS</p><h2>Próximos objetivos</h2></div><a class="button-link" href="#missions">Ver todas</a></div>
      <div class="mission-list">
        ${recent.length ? recent.map((mission) => `
          <div class="mission-row"><span class="mission-state"></span><div><b>${escapeHtml(mission.title)}</b><small>${escapeHtml(mission.subject)}</small></div><strong>+${mission.xp} XP</strong></div>
        `).join("") : '<p class="empty-state">Sem missões pendentes. Abre o módulo Missões.</p>'}
      </div>
    </section>`;
}
