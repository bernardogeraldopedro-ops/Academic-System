import Chart from "chart.js/auto";
import { getAll } from "../../data/database.js";
import { calculateDailyPhysicalMinutes } from "../../domain/physical-sessions.js";
import { isActivityOverdue } from "../../domain/activities.js";
import { getProgression } from "../../domain/progression.js";
import { getLocalDateString } from "../utils.js";

let xpChart;
let physicalChart;

export function getEvolutionAreaSummary(activities, physicalSessions, endDate = getLocalDateString()) {
  const academic = activities.filter((activity) => activity.category === "academic");
  const [year, month, day] = endDate.split("-").map(Number);
  const physicalDates = Array.from({ length: 7 }, (_, index) =>
    getLocalDateString(new Date(year, month - 1, day - 6 + index))
  );
  const physicalMinutes = physicalDates.map((date) =>
    calculateDailyPhysicalMinutes(physicalSessions, date)
  );

  return {
    academic: {
      completed: academic.filter((activity) => activity.status === "completed").length,
      pending: academic.filter((activity) =>
        activity.status === "planned" || activity.status === "in_progress"
      ).length,
      overdue: academic.filter((activity) => isActivityOverdue(activity, endDate)).length
    },
    physicalDates,
    physicalMinutes,
    physicalWeekTotal: physicalMinutes.reduce((sum, minutes) => sum + minutes, 0)
  };
}

export async function render(view) {
  xpChart?.destroy();
  physicalChart?.destroy();
  const [profiles, missions, events, focusSessions, activities, physicalSessions] = await Promise.all([
    getAll("profile"),
    getAll("missions"),
    getAll("xpEvents"),
    getAll("focusSessions"),
    getAll("activities"),
    getAll("physicalSessions")
  ]);
  const [profile] = profiles;
  const progress = getProgression(profile?.xp || 0);
  const completed = missions.filter((mission) => mission.done).length;
  const labels = ["Seg", "Ter", "Qua", "Qui", "Sex", "Sáb", "Dom"];
  const totals = labels.map((_, index) => events.filter((event) => {
    const date = new Date(event.date);
    return date.getDay() === (index + 1) % 7;
  }).reduce((sum, event) => sum + Math.max(0, Number(event.xp) || 0), 0));
  const today = getLocalDateString();
  const areaSummary = getEvolutionAreaSummary(activities, physicalSessions, today);
  const shortDates = areaSummary.physicalDates.map((date) => date.slice(5));

  view.innerHTML = `
    <div class="page-heading"><div><p class="eyebrow">ANÁLISE DE PROGRESSO</p><h1>Evolução</h1></div></div>
    <div class="stats-grid evolution-stats">
      <div class="stat panel"><b>Nível ${progress.level}</b><span>Patente ${progress.rank}</span></div>
      <div class="stat panel"><b>${progress.xp}</b><span>XP acumulado</span></div>
      <div class="stat panel"><b>${completed}</b><span>Missões concluídas</span></div>
      <div class="stat panel"><b>${focusSessions.length}</b><span>Sessões de foco</span></div>
      <div class="stat panel"><b>${areaSummary.academic.completed}</b><span>Actividades académicas concluídas</span></div>
      <div class="stat panel"><b>${areaSummary.academic.pending}</b><span>Actividades académicas pendentes</span></div>
      <div class="stat panel"><b>${areaSummary.academic.overdue}</b><span>Actividades académicas atrasadas</span></div>
      <div class="stat panel"><b>${areaSummary.physicalWeekTotal}</b><span>Minutos físicos nos últimos 7 dias</span></div>
    </div>
    <div class="evolution-chart-grid">
      <section class="panel chart-panel"><div class="panel-heading"><div><p class="eyebrow">PROGRESSÃO ACADÉMICA</p><h2>XP por dia da semana</h2></div></div><canvas id="xp-chart"></canvas></section>
      <section class="panel chart-panel"><div class="panel-heading"><div><p class="eyebrow">ACTIVIDADE FÍSICA</p><h2>Minutos por dia · últimos 7 dias</h2></div></div><canvas id="physical-chart"></canvas></section>
    </div>`;

  xpChart = new Chart(view.querySelector("#xp-chart"), {
    type: "line",
    data: {
      labels,
      datasets: [{
        label: "XP",
        data: totals,
        borderColor: "#58c8ff",
        backgroundColor: "rgba(88,200,255,.12)",
        borderWidth: 2,
        fill: true,
        tension: 0.35,
        pointRadius: 4
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: { legend: { display: false } },
      scales: {
        x: { grid: { color: "rgba(137,180,219,.10)" }, ticks: { color: "#9db2cb" } },
        y: { beginAtZero: true, grid: { color: "rgba(137,180,219,.10)" }, ticks: { color: "#9db2cb" } }
      }
    }
  });
  physicalChart = new Chart(view.querySelector("#physical-chart"), {
    type: "bar",
    data: {
      labels: shortDates,
      datasets: [{
        label: "Minutos físicos",
        data: areaSummary.physicalMinutes,
        borderColor: "#71dfb4",
        backgroundColor: "rgba(113,223,180,.28)",
        borderWidth: 1
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: { legend: { labels: { color: "#9db2cb" } } },
      scales: {
        x: { grid: { color: "rgba(137,180,219,.10)" }, ticks: { color: "#9db2cb" } },
        y: { beginAtZero: true, grid: { color: "rgba(137,180,219,.10)" }, ticks: { color: "#9db2cb" } }
      }
    }
  });
}
