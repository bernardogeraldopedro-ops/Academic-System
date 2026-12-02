import { getAll, put, setMissionDone, deleteMission, updateMission } from "../../data/database.js";
import { refreshHeader, escapeHtml } from "../utils.js";

export async function render(view) {
  await refreshHeader();
  let editingId = null;

  async function load() {
    const missions = await getAll("missions");
    const subjects = await getAll("subjects");
    const [profile] = await getAll("profile");
    const activeFilter = view.querySelector("#mission-filter")?.value || "all";
    const filtered = missions.filter((mission) =>
      activeFilter === "all" ? true : activeFilter === "done" ? mission.done : !mission.done
    );
    const editingMission = editingId
      ? missions.find((mission) => mission.id === editingId)
      : null;
    if (editingId && !editingMission) editingId = null;

    view.innerHTML = `
      <div class="page-heading"><div><p class="eyebrow">GESTÃO DE OBJETIVOS</p><h1>Missões</h1></div>
      <select id="mission-filter" aria-label="Filtrar missões"><option value="all">Todas</option><option value="pending">Pendentes</option><option value="done">Concluídas</option></select></div>
      <div class="mission-layout">
        <section class="panel"><div class="mission-list">${filtered.length ? filtered.map((mission) => `
          <div class="mission-row ${mission.done ? "done" : ""}">
            <input type="checkbox" data-mission="${mission.id}" ${mission.done ? "checked" : ""} aria-label="Concluir ${escapeHtml(mission.title)}">
            <div><b>${escapeHtml(mission.title)}</b><small>${escapeHtml(mission.subject)}${mission.dueDate ? ` · ${escapeHtml(mission.dueDate)}` : ""}</small></div>
            <strong>+${mission.xp} XP</strong>
            <button class="icon-button edit-mission" data-edit="${mission.id}" aria-label="Editar missão" title="Editar missão">✎</button>
            <button class="icon-button delete-mission" data-delete="${mission.id}" aria-label="Eliminar missão">×</button>
          </div>`).join("") : '<p class="empty-state">Nenhuma missão nesta vista.</p>'}</div></section>
        <section class="panel mission-form-panel">
          <p class="eyebrow">${editingMission ? "EDIÇÃO DE OBJETIVO" : "NOVA MISSÃO"}</p>
          <h2>${editingMission ? "Editar missão" : "Criar objetivo"}</h2>
          <form id="mission-form" novalidate>
            <div id="mission-form-error" class="form-error" role="alert" hidden></div>
            <label for="mission-title">Nome da missão</label><input id="mission-title" required maxlength="100" placeholder="Ex.: Resolver exercícios de SQL">
            <label for="mission-subject">Disciplina</label><select id="mission-subject">${subjects.map((subject) => `<option>${escapeHtml(subject.name)}</option>`).join("")}</select>
            <label for="mission-xp">Recompensa</label><select id="mission-xp"><option value="25">25 XP</option><option value="50" selected>50 XP</option><option value="75">75 XP</option><option value="100">100 XP</option></select>
            <label for="mission-date">Prazo</label><input id="mission-date" type="date">
            <div class="form-actions">
              <button type="submit">${editingMission ? "Guardar alterações" : "＋ Criar missão"}</button>
              ${editingMission ? '<button type="button" id="cancel-edit" class="secondary">Cancelar</button>' : ""}
            </div>
          </form>
        </section>
      </div>`;
    view.querySelector("#mission-filter").value = activeFilter;
    view.querySelector("#mission-filter").addEventListener("change", load);

    const titleInput = view.querySelector("#mission-title");
    const subjectSelect = view.querySelector("#mission-subject");
    const xpSelect = view.querySelector("#mission-xp");
    const dateInput = view.querySelector("#mission-date");
    if (editingMission) {
      titleInput.value = editingMission.title;
      subjectSelect.value = editingMission.subject;
      xpSelect.value = String([25, 50, 75, 100].includes(Number(editingMission.xp))
        ? Number(editingMission.xp)
        : 25);
      dateInput.value = editingMission.dueDate || "";
    }

    view.querySelector("#mission-form").addEventListener("submit", async (event) => {
      event.preventDefault();
      const title = titleInput.value.trim();
      const subject = subjectSelect.value.trim();
      const xp = Number(xpSelect.value);
      const error = view.querySelector("#mission-form-error");

      if (!title) {
        error.textContent = "Introduza um título para a missão.";
        error.hidden = false;
        titleInput.focus();
        return;
      }
      if (!subjects.some((item) => item.name === subject)) {
        error.textContent = "Seleccione uma disciplina válida.";
        error.hidden = false;
        subjectSelect.focus();
        return;
      }
      if (!Number.isFinite(xp) || xp <= 0 || ![25, 50, 75, 100].includes(xp)) {
        error.textContent = "Seleccione uma recompensa válida.";
        error.hidden = false;
        xpSelect.focus();
        return;
      }
      error.hidden = true;

      const submitButton = event.submitter;
      if (submitButton) submitButton.disabled = true;

      if (editingMission) {
        await updateMission(editingMission.id, {
          title,
          subject,
          xp,
          dueDate: dateInput.value || null
        });
        editingId = null;
      } else {
        await put("missions", {
          id: crypto.randomUUID(),
          title,
          subject,
          xp,
          dueDate: dateInput.value || null,
          done: false,
          createdAt: new Date().toISOString()
        });
      }
      await load();
    });
    view.querySelector("#cancel-edit")?.addEventListener("click", async () => {
      editingId = null;
      await load();
    });
    view.querySelectorAll("[data-edit]").forEach((button) => button.addEventListener("click", async () => {
      editingId = button.dataset.edit;
      await load();
      view.querySelector("#mission-title")?.focus();
    }));
    view.querySelectorAll("[data-mission]").forEach((checkbox) => checkbox.addEventListener("change", async () => {
      checkbox.disabled = true;
      await setMissionDone(checkbox.dataset.mission, checkbox.checked);
      await refreshHeader();
      await load();
    }));
    view.querySelectorAll("[data-delete]").forEach((button) => button.addEventListener("click", async () => {
      if (button.disabled) return;
      const mission = missions.find((item) => item.id === button.dataset.delete);
      if (!mission || !confirm(`Eliminar a missão "${mission.title}"?`)) return;
      button.disabled = true;
      await deleteMission(button.dataset.delete);
      await refreshHeader();
      await load();
    }));
  }
  await load();
}
