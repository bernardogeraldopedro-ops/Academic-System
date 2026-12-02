import "../css/app.css";
import { initDatabase, initializeDefaults, migrateLegacyData } from "./data/database.js";
import { createShell } from "./ui/shell.js";
import { registerRoutes, startRouter } from "./app/router.js";

async function main() {
  await initDatabase();
  await migrateLegacyData();
  await initializeDefaults();

  const app = document.querySelector("#app");
  app.innerHTML = createShell();
  registerRoutes();
  startRouter();
}

main().catch((error) => {
  document.querySelector("#app").innerHTML =
    '<main class="fatal-error"><h1>O sistema não pôde iniciar</h1><p>' +
    String(error.message || error) +
    "</p></main>";
});
