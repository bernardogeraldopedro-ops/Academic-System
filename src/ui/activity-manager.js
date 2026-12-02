import {
  createActivity,
  deleteActivity,
  getActivities,
  updateActivity
} from "../data/database.js";
import { isActivityOverdue } from "../domain/activities.js";
import { escapeHtml } from "./utils.js";

const CATEGORY_LABELS = {
  academic: "Académica",
  physical: "Física planeada",
  personal: "Pessoal",
  recovery: "Recuperação"
};
const STATUS_LABELS = {
  planned: "Planeada",
  in_progress: "Em curso",
  completed: "Concluída",
  cancelled: "Cancelada"
};
const PRIORITY_LABELS = {
  low: "Baixa",
  medium: "Média",
  high: "Alta"
};

function optionList(values, labels, selected = "") {
  return values.map((value) =>
    `<option value="${value}" ${selected === value ? "selected" : ""}>${labels[value]}</option>`
  ).join("");
}

export async function renderActivityManager(container, { categories, subjects = [] }) {
  let editingId = null;
  let feedback = null;

  async function load() {
    const [activities, storedSubjects] = await Promise.all([
      getActivities(),
      subjects.length ? Promise.resolve(subjects) : Promise.resolve([])
    ]);
    const categoryFilter = container.querySelector("#activity-category-filter")?.value || "all";
    const statusFilter = container.querySelector("#activity-status-filter")?.value || "all";
    const priorityFilter = container.querySelector("#activity-priority-filter")?.value || "all";
    const subjectFilter = container.querySelector("#activity-subject-filter")?.value || "all";
    const overdueFilter = container.querySelector("#activity-overdue-filter")?.checked || false;
    const editing = editingId ? activities.find((activity) => activity.id === editingId) : null;
    if (editingId && !editing) editingId = null;
    const visible = activities
      .filter((activity) => categories.includes(activity.category))
      .filter((activity) => categoryFilter === "all" || activity.category === categoryFilter)
      .filter((activity) => statusFilter === "all" || activity.status === statusFilter)
      .filter((activity) => priorityFilter === "all" || activity.priority === priorityFilter)
      .filter((activity) => subjectFilter === "all" || activity.subjectId === subjectFilter)
      .filter((activity) => !overdueFilter || isActivityOverdue(activity));

    container.innerHTML = `
      <div class="activity-manager">
        <section class="panel activity-list-panel">
          <div class="panel-heading"><div><p class="eyebrow">PLANEAMENTO</p><h2>Actividades</h2></div>
            <span class="activity-count">${visible.length} visíveis</span></div>
          <div class="activity-filters">
            <label>Área<select id="activity-category-filter">
              <option value="all">Todas</option>
              ${categories.map((category) => `<option value="${category}">${CATEGORY_LABELS[category]}</option>`).join("")}
            </select></label>
            <label>Estado<select id="activity-status-filter">
              <option value="all">Todos</option>${optionList(Object.keys(STATUS_LABELS), STATUS_LABELS)}
            </select></label>
            <label>Prioridade<select id="activity-priority-filter">
              <option value="all">Todas</option>${optionList(Object.keys(PRIORITY_LABELS), PRIORITY_LABELS)}
            </select></label>
            ${categories.includes("academic") ? `<label>Disciplina<select id="activity-subject-filter">
              <option value="all">Todas</option>${storedSubjects.map((subject) =>
                `<option value="${escapeHtml(subject.id)}">${escapeHtml(subject.name)}</option>`
              ).join("")}
            </select></label>` : ""}
            <label class="filter-check"><input id="activity-overdue-filter" type="checkbox">Atrasadas</label>
          </div>
          <div class="activity-list">
            ${visible.length ? visible.map((activity) => {
              const overdue = isActivityOverdue(activity);
              const subject = activity.category === "academic" && activity.subjectName
                ? ` · ${escapeHtml(activity.subjectName)}`
                : "";
              const dueDate = activity.dueDate
                ? ` · ${escapeHtml(activity.dueDate)}${overdue ? " · Atrasada" : ""}`
                : "";
              const duration = activity.durationMinutes
                ? ` · ${activity.durationMinutes} min`
                : "";
              return `<article class="activity-row ${overdue ? "overdue" : ""}">
                <div class="activity-main">
                  <div class="activity-title-line">
                    <h3>${escapeHtml(activity.title)}</h3>
                    <span class="category-tag category-${activity.category}">${CATEGORY_LABELS[activity.category]}</span>
                  </div>
                  ${activity.description ? `<p>${escapeHtml(activity.description)}</p>` : ""}
                  <small>${STATUS_LABELS[activity.status]} · Prioridade ${PRIORITY_LABELS[activity.priority]}${subject}${dueDate}${duration}</small>
                </div>
                <div class="activity-actions">
                  <button type="button" class="secondary" data-edit-activity="${escapeHtml(activity.id)}">Editar</button>
                  <button type="button" class="danger" data-delete-activity="${escapeHtml(activity.id)}">Eliminar</button>
                </div>
              </article>`;
            }).join("") : '<p class="empty-state">Não existem actividades para estes filtros.</p>'}
          </div>
        </section>
        <section class="panel activity-form-panel">
          <p class="eyebrow">${editing ? "EDIÇÃO" : "NOVA ACTIVIDADE"}</p>
          <h2>${editing ? "Editar actividade" : "Criar actividade"}</h2>
          <div id="activity-feedback" class="form-feedback" role="status" aria-live="polite"
            ${feedback ? "" : "hidden"}>${feedback ? escapeHtml(feedback.text) : ""}</div>
          <form id="activity-form" novalidate>
            <label for="activity-title">Título</label>
            <input id="activity-title" maxlength="100" required value="${escapeHtml(editing?.title || "")}">
            <label for="activity-description">Descrição (opcional)</label>
            <textarea id="activity-description" maxlength="500">${escapeHtml(editing?.description || "")}</textarea>
            <label for="activity-category">Área</label>
            <select id="activity-category" ${categories.length === 1 ? "disabled" : ""}>
              ${categories.map((category) =>
                `<option value="${category}" ${editing?.category === category ||
                  (!editing && category === categories[0]) ? "selected" : ""}>${CATEGORY_LABELS[category]}</option>`
              ).join("")}
            </select>
            <div id="activity-subject-field" ${editing?.category && editing.category !== "academic" ||
              !editing && !categories.includes("academic") ? "hidden" : ""}>
              <label for="activity-subject">Disciplina (opcional)</label>
              <select id="activity-subject">
                <option value="">Sem disciplina</option>
                ${storedSubjects.map((subject) =>
                  `<option value="${escapeHtml(subject.id)}" ${editing?.subjectId === subject.id ? "selected" : ""}>${escapeHtml(subject.name)}</option>`
                ).join("")}
              </select>
            </div>
            <label for="activity-date">Data de entrega (opcional)</label>
            <input id="activity-date" type="date" value="${escapeHtml(editing?.dueDate || "")}">
            <div class="activity-form-grid">
              <div><label for="activity-priority">Prioridade</label>
                <select id="activity-priority">${optionList(Object.keys(PRIORITY_LABELS), PRIORITY_LABELS, editing?.priority || "medium")}</select>
              </div>
              <div><label for="activity-duration">Duração estimada (min)</label>
                <input id="activity-duration" type="number" min="1" step="1"
                  value="${editing?.durationMinutes ?? ""}" placeholder="Opcional">
              </div>
            </div>
            <label for="activity-status">Estado</label>
            <select id="activity-status">${optionList(Object.keys(STATUS_LABELS), STATUS_LABELS, editing?.status || "planned")}</select>
            <div id="activity-error" class="form-error" role="alert" hidden></div>
            <div class="form-actions">
              <button type="submit">${editing ? "Guardar alterações" : "Criar actividade"}</button>
              ${editing ? '<button id="cancel-activity-edit" type="button" class="secondary">Cancelar</button>' : ""}
            </div>
          </form>
        </section>
      </div>`;

    const filterValues = {
      "#activity-category-filter": categoryFilter,
      "#activity-status-filter": statusFilter,
      "#activity-priority-filter": priorityFilter,
      "#activity-subject-filter": subjectFilter
    };
    for (const [selector, value] of Object.entries(filterValues)) {
      const field = container.querySelector(selector);
      if (field) field.value = value;
    }
    const overdue = container.querySelector("#activity-overdue-filter");
    if (overdue) overdue.checked = overdueFilter;
    container.querySelectorAll(".activity-filters select, #activity-overdue-filter")
      .forEach((field) => field.addEventListener("change", load));

    const categoryInput = container.querySelector("#activity-category");
    const subjectField = container.querySelector("#activity-subject-field");
    categoryInput.addEventListener("change", () => {
      subjectField.hidden = categoryInput.value !== "academic";
    });

    container.querySelector("#activity-form").addEventListener("submit", async (event) => {
      event.preventDefault();
      const form = event.currentTarget;
      const title = container.querySelector("#activity-title").value.trim();
      const category = categoryInput.value;
      const subjectId = category === "academic"
        ? container.querySelector("#activity-subject").value || null
        : null;
      const subject = storedSubjects.find((item) => item.id === subjectId);
      const durationValue = container.querySelector("#activity-duration").value;
      const changes = {
        title,
        description: container.querySelector("#activity-description").value,
        category,
        dueDate: container.querySelector("#activity-date").value || null,
        subjectId,
        subjectName: subject?.name || null,
        priority: container.querySelector("#activity-priority").value,
        status: container.querySelector("#activity-status").value,
        durationMinutes: durationValue ? Number(durationValue) : null
      };
      const error = container.querySelector("#activity-error");
      const submit = form.querySelector('[type="submit"]');
      submit.disabled = true;
      try {
        if (editing) {
          await updateActivity(editing.id, changes);
          editingId = null;
          feedback = { text: "Actividade actualizada com sucesso." };
        } else {
          await createActivity(changes);
          feedback = { text: "Actividade criada com sucesso." };
        }
        await load();
      } catch (reason) {
        error.textContent = reason.message || "Não foi possível guardar a actividade.";
        error.hidden = false;
        submit.disabled = false;
      }
    });

    container.querySelector("#cancel-activity-edit")?.addEventListener("click", async () => {
      editingId = null;
      feedback = null;
      await load();
    });
    container.querySelectorAll("[data-edit-activity]").forEach((button) =>
      button.addEventListener("click", async () => {
        editingId = button.dataset.editActivity;
        feedback = null;
        await load();
        container.querySelector("#activity-title")?.focus();
      })
    );
    container.querySelectorAll("[data-delete-activity]").forEach((button) =>
      button.addEventListener("click", async () => {
        if (!confirm("Eliminar esta actividade?")) return;
        button.disabled = true;
        try {
          await deleteActivity(button.dataset.deleteActivity);
          feedback = { text: "Actividade eliminada com sucesso." };
          await load();
        } catch (reason) {
          button.disabled = false;
          const status = container.querySelector("#activity-feedback");
          status.className = "form-feedback error";
          status.textContent = reason.message || "Não foi possível eliminar a actividade.";
          status.hidden = false;
        }
      })
    );
  }

  await load();
}
