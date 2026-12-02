import { syncProfileAvatarElements } from "../ui/utils.js";

const routes = new Map();

export function registerRoutes() {
  routes.set("dashboard", () => import("../ui/modules/dashboard.js"));
  routes.set("missions", () => import("../ui/modules/missions.js"));
  routes.set("academy", () => import("../ui/modules/academy.js"));
  routes.set("activities", () => import("../ui/modules/activities.js"));
  routes.set("physical", () => import("../ui/modules/physical-sessions.js"));
  routes.set("calendar", () => import("../ui/modules/calendar.js"));
  routes.set("focus", () => import("../ui/modules/focus.js"));
  routes.set("evolution", () => import("../ui/modules/evolution.js"));
  routes.set("achievements", () => import("../ui/modules/achievements.js"));
  routes.set("profile", () => import("../ui/modules/profile.js"));
}

export function startRouter() {
  const menuToggle = document.querySelector(".menu-toggle");
  const sidebar = document.querySelector(".sidebar");
  window.addEventListener("academy:profile-avatar-changed", (event) => {
    syncProfileAvatarElements(event.detail);
  });
  menuToggle.addEventListener("click", () => sidebar.classList.toggle("open"));
  document.querySelector("#current-date").textContent =
    new Date().toLocaleDateString("pt-PT", { weekday: "long", day: "2-digit", month: "long" });

  async function renderRoute() {
    const route = location.hash.slice(1) || "dashboard";
    const loader = routes.get(route) || routes.get("dashboard");
    document.querySelectorAll("[data-route]").forEach((link) =>
      link.classList.toggle("active", link.dataset.route === route)
    );
    sidebar.classList.remove("open");
    try {
      const module = await loader();
      await module.render(document.querySelector("#module-view"));
    } catch (error) {
      document.querySelector("#module-view").innerHTML =
        '<article class="panel error-panel"><h1>Módulo indisponível</h1><p>' +
        String(error.message || error) + "</p></article>";
    }
  }
  window.addEventListener("hashchange", renderRoute);
  renderRoute();
}
