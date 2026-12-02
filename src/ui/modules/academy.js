import { getAll, put } from "../../data/database.js";
import { renderActivityManager } from "../activity-manager.js";
import { escapeHtml } from "../utils.js";

export async function render(view) {
  const subjects = await getAll("subjects");
  view.innerHTML = `
    <div class="page-heading"><div><p class="eyebrow">ÁREAS DE DESENVOLVIMENTO</p><h1>Academia</h1></div></div>
    <section class="subject-grid">${subjects.map((subject, index) => `
      <article class="panel subject-card">
        <span class="area-number">${String(index + 1).padStart(2, "0")}</span>
        <h2>${escapeHtml(subject.name)}</h2>
        <div class="bar"><div class="fill" style="width:${subject.progress || 0}%"></div></div>
        <div class="subject-controls"><span>${subject.progress || 0}%</span><button data-subject="${escapeHtml(subject.id)}">＋ 10%</button></div>
      </article>`).join("")}</section>
    <div class="section-heading">
      <div><p class="eyebrow">PLANEADOR ACADÉMICO</p><h2>Actividades por disciplina</h2></div>
      <p>As actividades são independentes das missões e não atribuem XP.</p>
    </div>
    <div id="academic-activity-manager"></div>`;
  view.querySelectorAll("[data-subject]").forEach((button) => button.addEventListener("click", async () => {
    const subject = subjects.find((item) => item.id === button.dataset.subject);
    subject.progress = Math.min(100, (subject.progress || 0) + 10);
    await put("subjects", subject);
    await render(view);
  }));
  await renderActivityManager(view.querySelector("#academic-activity-manager"), {
    categories: ["academic"],
    subjects
  });
}
