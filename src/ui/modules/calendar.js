import { getAll, put, remove } from "../../data/database.js";
import { escapeHtml } from "../utils.js";

export function getCalendarPlanningItems(events, missions, activities, subjects = []) {
  const subjectNames = new Map(subjects.map((subject) => [subject.id, subject.name]));
  return [
    ...events.map((event) => ({
      id: event.id,
      date: event.date,
      title: event.title,
      type: "event"
    })),
    ...missions.filter((mission) => mission.dueDate)
      .map((mission) => ({ date: mission.dueDate, title: mission.title, type: "mission" })),
    ...activities.filter((activity) => activity.dueDate && activity.status !== "cancelled")
      .map((activity) => ({
        date: activity.dueDate,
        title: activity.title,
        type: activity.category,
        subjectName: subjectNames.get(activity.subjectId)
      }))
  ].sort((firstItem, secondItem) => firstItem.date.localeCompare(secondItem.date));
}

export async function render(view) {
  const today = new Date();
  const year = today.getFullYear();
  const month = today.getMonth();
  const [events, missions, activities, physicalSessions, subjects] = await Promise.all([
    getAll("calendar"),
    getAll("missions"),
    getAll("activities"),
    getAll("physicalSessions"),
    getAll("subjects")
  ]);
  const monthName = today.toLocaleDateString("pt-PT", { month: "long", year: "numeric" });
  const first = new Date(year, month, 1).getDay();
  const mondayOffset = (first + 6) % 7;
  const days = new Date(year, month + 1, 0).getDate();
  const cells = [];
  for (let i = 0; i < mondayOffset; i++) cells.push('<div class="calendar-cell muted-cell"></div>');
  for (let day = 1; day <= days; day++) {
    const date = `${year}-${String(month + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
    const dayEvents = events.filter((event) => event.date === date);
    const missionEvents = missions.filter((mission) => mission.dueDate === date);
    const plannedActivities = activities.filter((activity) =>
      activity.dueDate === date && activity.status !== "cancelled"
    );
    const realizedSessions = physicalSessions.filter((session) => session.date === date);
    const all = [
      ...dayEvents.map((event) => ({ ...event, type: "event" })),
      ...missionEvents.map((mission) => ({ ...mission, type: "mission" })),
      ...plannedActivities.map((activity) => ({ ...activity, type: activity.category }))
    ];
    cells.push(`<div class="calendar-cell ${date === `${year}-${String(month + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}` ? "today" : ""}">
      <b>${day}</b>
      ${all.slice(0, 3).map((item) =>
        `<small class="calendar-item calendar-${item.type}" title="${escapeHtml(item.title)}">${escapeHtml(item.title)}</small>`
      ).join("")}
      ${all.length > 3 ? `<small class="calendar-overflow">+${all.length - 3}</small>` : ""}
      ${realizedSessions.length
        ? `<span class="calendar-session-marker" title="${realizedSessions.length} sessão(ões) física(s) realizada(s)">● ${realizedSessions.length}</span>`
        : ""}
    </div>`);
  }
  const planningItems = getCalendarPlanningItems(events, missions, activities, subjects);
  const monthSessions = physicalSessions
    .filter((session) => session.date.slice(0, 7) === `${year}-${String(month + 1).padStart(2, "0")}`)
    .sort((firstSession, secondSession) =>
      secondSession.date.localeCompare(firstSession.date) ||
      secondSession.createdAt.localeCompare(firstSession.createdAt)
    );

  view.innerHTML = `
    <div class="page-heading"><div><p class="eyebrow">PLANEAMENTO ACADÉMICO</p><h1>Calendário</h1></div></div>
    <div class="calendar-layout">
      <section class="panel"><div class="calendar-header"><h2>${escapeHtml(monthName)}</h2></div>
        <div class="calendar-weekdays">${["Seg","Ter","Qua","Qui","Sex","Sáb","Dom"].map((day) => `<b>${day}</b>`).join("")}</div>
        <div class="calendar-grid">${cells.join("")}</div>
        <div class="calendar-legend">
          <span class="calendar-academic">● Académica</span><span class="calendar-physical">● Física planeada</span>
          <span class="calendar-personal">● Pessoal</span><span class="calendar-recovery">● Recuperação</span>
          <span class="calendar-session-marker">● Sessão realizada</span>
        </div>
      </section>
      <section class="calendar-side-sections">
        <div class="panel"><p class="eyebrow">NOVO EVENTO</p><h2>Agenda</h2>
        <form id="event-form"><label>Título</label><input id="event-title" required maxlength="80">
          <label>Data</label><input id="event-date" type="date" required value="${year}-${String(month + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}">
          <button>Criar evento</button></form>
        </div>
        <div class="panel"><div class="panel-heading"><div><p class="eyebrow">AGENDA E PRAZOS</p><h2>Eventos e actividades planeados</h2></div></div>
          <div class="event-list">${planningItems.length ? planningItems.map((item) => `
            <div class="calendar-list-item">
              <span>${escapeHtml(item.date)}</span>
              <div><b class="calendar-text-${item.type}">${escapeHtml(item.title)}</b>
                <small>${item.type === "event" ? "Evento" : item.type === "mission"
                  ? "Missão" : `${item.type === "academic" ? "Académica" : item.type === "physical"
                    ? "Física planeada" : item.type === "personal" ? "Pessoal" : "Recuperação"}${
                    item.subjectName ? ` · ${escapeHtml(item.subjectName)}` : ""}`}</small>
              </div>
              ${item.type === "event"
                ? `<button type="button" class="icon-button" data-remove-event="${escapeHtml(item.id)}" aria-label="Eliminar evento">×</button>`
                : ""}
            </div>`).join("") : '<p class="empty-state">Sem prazos ou eventos registados.</p>'}</div>
        </div>
        <div class="panel realized-session-panel"><div class="panel-heading"><div>
          <p class="eyebrow">REGISTO SEPARADO</p><h2>Sessões físicas realizadas</h2></div>
          <a class="button-link" href="#physical">Ver sessões</a></div>
          ${monthSessions.length ? `<div class="event-list">${monthSessions.map((session) => `
            <div><span>${escapeHtml(session.date)}</span><div><b>${escapeHtml(session.activity)}</b>
              <small>${session.durationMinutes} min${session.observation ? ` · ${escapeHtml(session.observation)}` : ""}</small>
            </div></div>`).join("")}</div>` : '<p class="empty-state">Sem sessões realizadas neste mês.</p>'}
        </div>
      </section>
    </div>`;

  view.querySelector("#event-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    const title = view.querySelector("#event-title").value.trim();
    const date = view.querySelector("#event-date").value;
    if (!title || !date) return;
    const button = event.currentTarget.querySelector('[type="submit"]');
    button.disabled = true;
    try {
      await put("calendar", { id: crypto.randomUUID(), title, date });
    } catch (error) {
      button.disabled = false;
      view.querySelector("#event-form").insertAdjacentHTML(
        "beforeend",
        `<p class="form-error" role="alert">${escapeHtml(error.message || "Não foi possível criar o evento.")}</p>`
      );
      return;
    }
    await render(view);
  });
  view.querySelectorAll("[data-remove-event]").forEach((button) => button.addEventListener("click", async () => {
    const id = button.dataset.removeEvent;
    if (!id || !confirm("Eliminar este evento?")) return;
    button.disabled = true;
    try {
      await remove("calendar", id);
      await render(view);
    } catch (error) {
      button.disabled = false;
      button.title = error.message || "Não foi possível eliminar o evento.";
    }
  }));
}
