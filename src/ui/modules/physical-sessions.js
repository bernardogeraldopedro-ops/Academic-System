import {
  createPhysicalSession,
  deletePhysicalSession,
  getPhysicalDailyGoal,
  getPhysicalSessions,
  updatePhysicalSession
} from "../../data/database.js";
import { calculateDailyPhysicalProgress } from "../../domain/physical-sessions.js";
import { escapeHtml, getLocalDateString } from "../utils.js";

export async function render(view) {
  let editingId = null;
  let selectedDate = getLocalDateString();
  let feedback = null;

  async function load() {
    const [sessions, goalMinutes] = await Promise.all([
      getPhysicalSessions(),
      getPhysicalDailyGoal()
    ]);
    const edit = editingId ? sessions.find((session) => session.id === editingId) : null;
    if (editingId && !edit) editingId = null;
    const summaryDate = selectedDate || getLocalDateString();
    const progress = calculateDailyPhysicalProgress(sessions, summaryDate, goalMinutes);
    const visibleSessions = selectedDate
      ? sessions.filter((session) => session.date === selectedDate)
      : sessions.slice();
    visibleSessions.sort((first, second) =>
      second.date.localeCompare(first.date) ||
      second.createdAt.localeCompare(first.createdAt)
    );

    view.innerHTML = `
      <div class="page-heading">
        <div><p class="eyebrow">BEM-ESTAR E CONSISTÊNCIA</p><h1>Área Física</h1>
          <p class="page-description">Regista sessões realizadas. Não há XP nem penalizações associados.</p>
        </div>
      </div>
      <section class="physical-summary panel">
        <div class="panel-heading"><div><p class="eyebrow">RESUMO DIÁRIO · ${escapeHtml(summaryDate)}</p>
          <h2>${progress.goalReached ? "Meta diária atingida" : "Progresso diário"}</h2></div>
          <a class="button-link" href="#profile">Alterar meta no Perfil</a>
        </div>
        <div class="physical-summary-stats">
          <div><b>${progress.totalMinutes}</b><span>minutos realizados</span></div>
          <div><b>${progress.goalMinutes}</b><span>meta diária (min)</span></div>
          <div><b>${progress.progressPercent}%</b><span>progresso</span></div>
        </div>
        <div class="bar" role="progressbar" aria-label="Progresso da meta diária"
          aria-valuemin="0" aria-valuemax="100" aria-valuenow="${progress.progressPercent}">
          <div class="fill" style="width:${progress.progressPercent}%"></div>
        </div>
        <p class="goal-status">${progress.goalReached
          ? "A meta foi atingida."
          : `${Math.max(0, progress.goalMinutes - progress.totalMinutes)} min para a meta, sem penalização.`}</p>
      </section>
      <div class="physical-layout">
        <section class="panel physical-history">
          <div class="panel-heading"><div><p class="eyebrow">REGISTOS</p><h2>Sessões físicas</h2></div>
            <button type="button" class="secondary" id="show-all-sessions">Ver histórico completo</button>
          </div>
          <label for="physical-date-filter">Consultar data</label>
          <input id="physical-date-filter" type="date" value="${escapeHtml(selectedDate || getLocalDateString())}">
          <div class="physical-session-list">
            ${visibleSessions.length ? visibleSessions.map((session) => `
              <article class="physical-session-row">
                <div><h3>${escapeHtml(session.activity)}</h3>
                  <small>${escapeHtml(session.date)} · ${session.durationMinutes} min</small>
                  ${session.observation ? `<p>${escapeHtml(session.observation)}</p>` : ""}
                </div>
                <div class="activity-actions">
                  <button type="button" class="secondary" data-edit-session="${escapeHtml(session.id)}">Editar</button>
                  <button type="button" class="danger" data-delete-session="${escapeHtml(session.id)}">Eliminar</button>
                </div>
              </article>`).join("") : '<p class="empty-state">Nenhuma sessão registada para esta data.</p>'}
          </div>
        </section>
        <section class="panel physical-form-panel">
          <p class="eyebrow">${edit ? "EDIÇÃO DE REGISTO" : "NOVA SESSÃO"}</p>
          <h2>${edit ? "Editar sessão" : "Registar sessão"}</h2>
          <div id="physical-feedback" class="form-feedback" role="status" aria-live="polite"
            ${feedback ? "" : "hidden"}>${feedback ? escapeHtml(feedback.text) : ""}</div>
          <form id="physical-session-form" novalidate>
            <label for="session-activity">Actividade realizada</label>
            <input id="session-activity" required
              value="${escapeHtml(edit?.activity || "")}" placeholder="Ex.: Caminhada">
            <label for="session-date">Data</label>
            <input id="session-date" type="date" required value="${escapeHtml(edit?.date || getLocalDateString())}">
            <label for="session-duration">Duração (minutos)</label>
            <input id="session-duration" type="number" min="1" step="1" required
              value="${edit?.durationMinutes ?? ""}">
            <label for="session-observation">Observação (opcional)</label>
            <textarea id="session-observation">${escapeHtml(edit?.observation || "")}</textarea>
            <div id="physical-session-error" class="form-error" role="alert" hidden></div>
            <div class="form-actions">
              <button type="submit">${edit ? "Guardar alterações" : "Registar sessão"}</button>
              ${edit ? '<button type="button" id="cancel-session-edit" class="secondary">Cancelar</button>' : ""}
            </div>
          </form>
        </section>
      </div>`;

    view.querySelector("#physical-date-filter").addEventListener("change", (event) => {
      selectedDate = event.target.value || getLocalDateString();
      load();
    });
    view.querySelector("#show-all-sessions").addEventListener("click", () => {
      selectedDate = null;
      load();
    });
    view.querySelector("#physical-session-form").addEventListener("submit", async (event) => {
      event.preventDefault();
      const error = view.querySelector("#physical-session-error");
      const submit = event.currentTarget.querySelector('[type="submit"]');
      submit.disabled = true;
      const values = {
        activity: view.querySelector("#session-activity").value.trim(),
        date: view.querySelector("#session-date").value,
        durationMinutes: Number(view.querySelector("#session-duration").value),
        observation: view.querySelector("#session-observation").value.trim()
      };
      try {
        if (edit) {
          await updatePhysicalSession(edit.id, values);
          editingId = null;
          selectedDate = values.date;
          feedback = { text: "Sessão actualizada com sucesso." };
        } else {
          await createPhysicalSession(values);
          selectedDate = values.date;
          feedback = { text: "Sessão registada com sucesso." };
        }
        await load();
      } catch (reason) {
        error.textContent = reason.message || "Não foi possível guardar a sessão.";
        error.hidden = false;
        submit.disabled = false;
      }
    });
    view.querySelector("#cancel-session-edit")?.addEventListener("click", () => {
      editingId = null;
      feedback = null;
      load();
    });
    view.querySelectorAll("[data-edit-session]").forEach((button) =>
      button.addEventListener("click", () => {
        editingId = button.dataset.editSession;
        feedback = null;
        load();
      })
    );
    view.querySelectorAll("[data-delete-session]").forEach((button) =>
      button.addEventListener("click", async () => {
        if (!confirm("Eliminar esta sessão física?")) return;
        button.disabled = true;
        try {
          await deletePhysicalSession(button.dataset.deleteSession);
          feedback = { text: "Sessão eliminada com sucesso." };
          await load();
        } catch (reason) {
          button.disabled = false;
          const status = view.querySelector("#physical-feedback");
          status.className = "form-feedback error";
          status.textContent = reason.message || "Não foi possível eliminar a sessão.";
          status.hidden = false;
        }
      })
    );
  }

  await load();
}
