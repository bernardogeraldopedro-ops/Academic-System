import { renderActivityManager } from "../activity-manager.js";

export async function render(view) {
  view.innerHTML = `
    <div class="page-heading">
      <div><p class="eyebrow">DESENVOLVIMENTO INTEGRAL</p><h1>Actividades pessoais</h1>
        <p class="page-description">Planeia actividades pessoais, físicas ou de recuperação. A recuperação é opcional.</p>
      </div>
    </div>
    <div id="personal-activity-manager"></div>
    <p class="activity-note">Actividades planeadas não são sessões realizadas e não atribuem XP.</p>`;
  await renderActivityManager(view.querySelector("#personal-activity-manager"), {
    categories: ["physical", "personal", "recovery"]
  });
}
