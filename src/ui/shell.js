const links = [
  ["dashboard", "Dashboard", "01"],
  ["missions", "Missões", "02"],
  ["academy", "Academia", "03"],
  ["activities", "Actividades", "04"],
  ["physical", "Área Física", "05"],
  ["calendar", "Calendário", "06"],
  ["focus", "Focus Mode", "07"],
  ["evolution", "Evolução", "08"],
  ["achievements", "Conquistas", "09"],
  ["profile", "Perfil", "10"]
];

export function createShell() {
  return `
    <div class="app-shell">
      <aside class="sidebar">
        <a class="brand" href="#dashboard" aria-label="Academy System">
          <span class="brand-mark">A</span>
          <span><b>ACADEMY</b><small>SYSTEM</small></span>
        </a>
        <nav class="main-nav" aria-label="Navegação principal">
          ${links.map(([route, label, number]) =>
            `<a href="#${route}" data-route="${route}"><span>${number}</span>${label}</a>`
          ).join("")}
        </nav>
        <div class="system-status"><i></i> SISTEMA ONLINE</div>
      </aside>
      <main class="workspace">
        <header class="topbar">
          <button class="menu-toggle" aria-label="Abrir navegação">☰</button>
          <time id="current-date"></time>
          <div class="player-chip"><span id="header-level">NÍVEL 1</span><b id="header-rank">E</b></div>
        </header>
        <section id="module-view" class="module-view" tabindex="-1"></section>
      </main>
    </div>`;
}
