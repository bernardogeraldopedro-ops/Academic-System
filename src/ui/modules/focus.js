import { getAll, put } from "../../data/database.js";

export async function render(view) {
  let remaining = 25 * 60;
  let intervalId = null;
  let running = false;
  view.innerHTML = `
    <div class="page-heading"><div><p class="eyebrow">MODO DE CONCENTRAÇÃO</p><h1>Focus Mode</h1></div></div>
    <div class="focus-layout">
      <section class="panel focus-panel"><p class="eyebrow">SESSÃO ACTIVA</p><div class="timer-ring"><div><strong id="timer">25:00</strong><span>FOCO</span></div></div>
        <div class="timer-actions"><button id="timer-toggle">Iniciar</button><button id="timer-reset" class="secondary">Reiniciar</button></div>
      </section>
      <section class="panel"><p class="eyebrow">CONFIGURAÇÃO</p><h2>Presets</h2>
        <div class="preset-grid"><button data-minutes="25">25 min</button><button data-minutes="45" class="secondary">45 min</button><button data-minutes="60" class="secondary">60 min</button></div>
        <h2>Sessões recentes</h2><div id="focus-history"></div>
      </section>
    </div>`;

  async function history() {
    const sessions = await getAll("focusSessions");
    document.querySelector("#focus-history").innerHTML = sessions.reverse().slice(0, 5).map((session) =>
      `<div class="history-row"><span>${new Date(session.date).toLocaleDateString("pt-PT")}</span><b>${session.minutes} min</b></div>`
    ).join("") || '<p class="empty-state">Sem sessões registadas.</p>';
  }
  function paint() {
    const minutes = Math.floor(remaining / 60);
    const seconds = remaining % 60;
    document.querySelector("#timer").textContent = `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
  }
  async function finish(minutes) {
    await put("focusSessions", { id: crypto.randomUUID(), minutes, date: new Date().toISOString() });
    await history();
  }
  document.querySelector("#timer-toggle").addEventListener("click", () => {
    if (running) {
      clearInterval(intervalId);
      running = false;
      document.querySelector("#timer-toggle").textContent = "Continuar";
      return;
    }
    running = true;
    document.querySelector("#timer-toggle").textContent = "Pausar";
    intervalId = setInterval(async () => {
      remaining -= 1;
      paint();
      if (remaining <= 0) {
        clearInterval(intervalId);
        running = false;
        const preset = view.dataset.minutes ? Number(view.dataset.minutes) : 25;
        await finish(preset);
        document.querySelector("#timer-toggle").textContent = "Iniciar";
      }
    }, 1000);
  });
  document.querySelector("#timer-reset").addEventListener("click", () => {
    clearInterval(intervalId);
    running = false;
    remaining = view.dataset.minutes ? Number(view.dataset.minutes) * 60 : 25 * 60;
    document.querySelector("#timer-toggle").textContent = "Iniciar";
    paint();
  });
  view.querySelectorAll("[data-minutes]").forEach((button) => button.addEventListener("click", () => {
    clearInterval(intervalId);
    running = false;
    view.dataset.minutes = button.dataset.minutes;
    remaining = Number(button.dataset.minutes) * 60;
    document.querySelector("#timer-toggle").textContent = "Iniciar";
    paint();
  }));
  await history();
}
