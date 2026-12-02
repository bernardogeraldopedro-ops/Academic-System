import {
  getAll,
  createBackup,
  getBackupRestorePlan,
  getPhysicalDailyGoal,
  parseBackup,
  put,
  restoreBackup,
  setPhysicalDailyGoal,
  updateProfileAvatar
} from "../../data/database.js";
import { getProgression } from "../../domain/progression.js";
import { processAvatarFile } from "../../domain/avatar.js";
import {
  escapeHtml,
  getProfileAvatarContent,
  notifyProfileAvatarChanged
} from "../utils.js";

export async function render(view) {
  const [[profile], physicalGoal] = await Promise.all([
    getAll("profile"),
    getPhysicalDailyGoal()
  ]);
  const progress = getProgression(profile?.xp || 0);
  let pendingBackup = null;
  let pendingAvatar = profile?.avatarDataUrl || null;
  let avatarChanged = false;
  view.innerHTML = `
    <div class="page-heading"><div><p class="eyebrow">IDENTIDADE DO JOGADOR</p><h1>Perfil</h1></div></div>
    <div class="profile-layout">
      <section class="panel profile-card">
        <div class="avatar profile-avatar user-avatar" aria-label="Fotografia de perfil">
          <div class="user-avatar-content">${getProfileAvatarContent(profile)}</div>
        </div>
        <p class="eyebrow">CAÇADOR ACTIVO</p><h2>${escapeHtml(profile?.name || "Caçador")}</h2>
        <div class="profile-rank"><span>PATENTE</span><b>${progress.rank}</b></div>
      </section>
      <section class="panel"><p class="eyebrow">CONFIGURAÇÃO</p><h2>Dados do sistema</h2>
        <form id="profile-form"><label for="profile-name">Nome</label><input id="profile-name" maxlength="50" value="${escapeHtml(profile?.name || "Caçador")}">
          <button>Guardar perfil</button>
          <div id="profile-status" class="form-feedback" role="status" aria-live="polite" hidden></div>
        </form>
        <div class="avatar-settings">
          <label for="profile-avatar-file">Fotografia de perfil</label>
          <input id="profile-avatar-file" type="file"
            accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp" hidden>
          <div class="avatar-actions">
            <button type="button" id="select-avatar" class="secondary">Seleccionar fotografia</button>
            <button type="button" id="save-avatar" ${!avatarChanged ? "disabled" : ""}>Guardar fotografia</button>
            <button type="button" id="remove-avatar" class="danger" ${!profile?.avatarDataUrl ? "disabled" : ""}>Remover fotografia</button>
          </div>
          <small class="avatar-help">JPG, PNG ou WEBP · máximo 5 MB. A imagem é redimensionada até 512 px.</small>
          <div id="avatar-status" class="form-feedback" role="status" aria-live="polite" hidden></div>
        </div>
        <form id="physical-goal-form" class="goal-form" novalidate>
          <label for="physical-goal">Meta física diária (minutos)</label>
          <input id="physical-goal" type="number" min="1" step="1" required value="${physicalGoal}">
          <button type="submit" class="secondary">Guardar meta</button>
          <div id="goal-status" class="form-feedback" role="status" aria-live="polite" hidden></div>
        </form>
        <div class="backup-actions">
          <button id="export-data" class="secondary">Exportar backup</button>
          <button id="select-import" type="button" class="secondary">Importar backup</button>
          <button id="clear-data" class="danger">Apagar dados locais</button>
        </div>
        <input id="import-file" type="file" accept=".json,application/json" hidden>
        <div id="backup-status" class="backup-status" role="status" hidden></div>
        <div id="backup-summary" class="backup-summary" hidden></div>
        <button id="confirm-import" class="secondary" type="button" hidden>Confirmar restauração</button>
      </section>
    </div>`;

  view.querySelector("#profile-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    const form = event.currentTarget;
    const button = form.querySelector('[type="submit"]');
    const status = view.querySelector("#profile-status");
    profile.name = view.querySelector("#profile-name").value.trim() || "Caçador";
    button.disabled = true;
    try {
      await put("profile", profile);
      status.className = "form-feedback success";
      status.textContent = "Perfil guardado.";
      status.hidden = false;
      view.querySelector(".profile-card h2").textContent = profile.name;
    } catch (error) {
      status.className = "form-feedback error";
      status.textContent = `Não foi possível guardar o perfil: ${error.message}`;
      status.hidden = false;
    } finally {
      button.disabled = false;
    }
  });
  const avatarInput = view.querySelector("#profile-avatar-file");
  const selectAvatar = view.querySelector("#select-avatar");
  const saveAvatar = view.querySelector("#save-avatar");
  const removeAvatar = view.querySelector("#remove-avatar");
  const avatarStatus = view.querySelector("#avatar-status");
  const refreshAvatarButtons = () => {
    saveAvatar.disabled = !avatarChanged;
    removeAvatar.disabled = !profile?.avatarDataUrl && !avatarChanged;
    removeAvatar.textContent = avatarChanged
      ? "Cancelar pré-visualização"
      : "Remover fotografia";
  };
  refreshAvatarButtons();
  selectAvatar.addEventListener("click", () => avatarInput.click());
  avatarInput.addEventListener("change", async () => {
    const file = avatarInput.files?.[0];
    if (!file) return;
    selectAvatar.disabled = true;
    avatarStatus.hidden = true;
    try {
      pendingAvatar = await processAvatarFile(file);
      avatarChanged = pendingAvatar !== (profile?.avatarDataUrl || null);
      view.querySelector(".user-avatar-content").innerHTML =
        getProfileAvatarContent({ ...profile, avatarDataUrl: pendingAvatar });
      refreshAvatarButtons();
      avatarStatus.className = "form-feedback success";
      avatarStatus.textContent = "Pré-visualização pronta. Guarde para aplicar a fotografia.";
      avatarStatus.hidden = false;
    } catch (error) {
      pendingAvatar = profile?.avatarDataUrl || null;
      avatarChanged = false;
      view.querySelector(".user-avatar-content").innerHTML =
        getProfileAvatarContent(profile);
      refreshAvatarButtons();
      avatarStatus.className = "form-feedback error";
      avatarStatus.textContent = error.message || "Não foi possível processar a fotografia.";
      avatarStatus.hidden = false;
    } finally {
      selectAvatar.disabled = false;
      avatarInput.value = "";
    }
  });
  saveAvatar.addEventListener("click", async () => {
    if (!avatarChanged || !pendingAvatar) return;
    saveAvatar.disabled = true;
    try {
      const savedProfile = await updateProfileAvatar(pendingAvatar);
      profile.avatarDataUrl = savedProfile.avatarDataUrl;
      avatarChanged = false;
      notifyProfileAvatarChanged(savedProfile);
      refreshAvatarButtons();
      avatarStatus.className = "form-feedback success";
      avatarStatus.textContent = "Fotografia guardada no perfil.";
      avatarStatus.hidden = false;
    } catch (error) {
      saveAvatar.disabled = false;
      avatarStatus.className = "form-feedback error";
      avatarStatus.textContent = error.message || "Não foi possível guardar a fotografia.";
      avatarStatus.hidden = false;
    }
  });
  removeAvatar.addEventListener("click", async () => {
    if (avatarChanged) {
      pendingAvatar = profile?.avatarDataUrl || null;
      avatarChanged = false;
      view.querySelector(".user-avatar-content").innerHTML =
        getProfileAvatarContent(profile);
      refreshAvatarButtons();
      avatarStatus.className = "form-feedback";
      avatarStatus.textContent = "Pré-visualização descartada.";
      avatarStatus.hidden = false;
      return;
    }
    if (!profile?.avatarDataUrl) return;
    removeAvatar.disabled = true;
    try {
      const savedProfile = await updateProfileAvatar(null);
      delete profile.avatarDataUrl;
      pendingAvatar = null;
      avatarChanged = false;
      notifyProfileAvatarChanged(savedProfile);
      refreshAvatarButtons();
      avatarStatus.className = "form-feedback success";
      avatarStatus.textContent = "Fotografia removida do perfil.";
      avatarStatus.hidden = false;
    } catch (error) {
      refreshAvatarButtons();
      avatarStatus.className = "form-feedback error";
      avatarStatus.textContent = error.message || "Não foi possível remover a fotografia.";
      avatarStatus.hidden = false;
    }
  });
  view.querySelector("#physical-goal-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    const form = event.currentTarget;
    const button = form.querySelector('[type="submit"]');
    const status = view.querySelector("#goal-status");
    const minutes = Number(view.querySelector("#physical-goal").value);
    button.disabled = true;
    try {
      await setPhysicalDailyGoal(minutes);
      status.className = "form-feedback success";
      status.textContent = `Meta diária actualizada para ${minutes} minutos.`;
      status.hidden = false;
    } catch (error) {
      status.className = "form-feedback error";
      status.textContent = error.message || "Introduza um número inteiro positivo.";
      status.hidden = false;
    } finally {
      button.disabled = false;
    }
  });
  view.querySelector("#export-data").addEventListener("click", async () => {
    const status = view.querySelector("#backup-status");
    try {
      const backup = await createBackup();
      const url = URL.createObjectURL(new Blob(
        [JSON.stringify(backup, null, 2)],
        { type: "application/json" }
      ));
      const link = document.createElement("a");
      link.href = url;
      link.download = "academy-system-backup.json";
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      status.className = "backup-status success";
      status.textContent = "Backup exportado com sucesso.";
      status.hidden = false;
    } catch (error) {
      status.className = "backup-status error";
      status.textContent = `Não foi possível exportar: ${error.message}`;
      status.hidden = false;
    }
  });
  view.querySelector("#select-import").addEventListener("click", () => {
    view.querySelector("#import-file").click();
  });
  view.querySelector("#import-file").addEventListener("change", async (event) => {
    const file = event.target.files[0];
    const status = view.querySelector("#backup-status");
    const summary = view.querySelector("#backup-summary");
    const confirmButton = view.querySelector("#confirm-import");
    pendingBackup = null;
    summary.hidden = true;
    confirmButton.hidden = true;
    if (!file) return;

    try {
      const text = await file.text();
      const backup = parseBackup(text);
      const plan = getBackupRestorePlan(backup);
      pendingBackup = backup;
      const storeLabels = {
        profile: "Perfil",
        missions: "Missões",
        subjects: "Disciplinas",
        calendar: "Eventos do calendário",
        focusSessions: "Sessões de foco",
        achievements: "Conquistas",
        xpEvents: "Eventos de XP",
        settings: "Configurações",
        activities: "Actividades",
        physicalSessions: "Sessões físicas"
      };
      summary.innerHTML = `
        <b>Resumo da restauração — Backup V${plan.backupVersion}</b>
        ${plan.stores.map((store) => `
          <span>${storeLabels[store.name]}: ${
            store.restored ? `${store.count} registos a restaurar` : "ficará vazia"
          }</span>`).join("")}
        ${plan.emptyStores.length
          ? `<small>Aviso de compatibilidade: as stores ${plan.emptyStores
            .map((store) => storeLabels[store]).join(" e ")} não existem neste backup e ficarão vazias.</small>`
          : ""}
        ${plan.defaultGoalRequired
          ? "<small>A meta física não existe no backup e será restaurada com o valor padrão de 60 minutos.</small>"
          : ""}
        <small>Criado em ${escapeHtml(new Date(plan.createdAt).toLocaleString("pt-PT"))}</small>`;
      summary.hidden = false;
      confirmButton.hidden = false;
      status.className = "backup-status";
      status.textContent = "Backup válido. Confirme a restauração antes de substituir os dados actuais.";
      status.hidden = false;
    } catch (error) {
      status.className = "backup-status error";
      status.textContent = error.message;
      status.hidden = false;
    } finally {
      event.target.value = "";
    }
  });
  view.querySelector("#confirm-import").addEventListener("click", async () => {
    if (!pendingBackup) return;
    if (!confirm("Substituir todos os dados locais pelos dados deste backup?")) return;
    const status = view.querySelector("#backup-status");
    const confirmButton = view.querySelector("#confirm-import");
    confirmButton.disabled = true;
    try {
      const result = await restoreBackup(pendingBackup, { confirmed: true });
      pendingBackup = null;
      status.className = "backup-status success";
      status.textContent = "Backup restaurado com sucesso.";
      status.hidden = false;
      view.querySelector("#backup-summary").hidden = true;
      confirmButton.hidden = true;
      await render(view);
    } catch (error) {
      status.className = "backup-status error";
      status.textContent = `Restauro cancelado. Os dados existentes foram preservados: ${error.message}`;
      status.hidden = false;
      confirmButton.disabled = false;
    }
  });
  view.querySelector("#clear-data").addEventListener("click", () => {
    if (!confirm("Apagar todos os dados locais da versão 2.0?")) return;
    indexedDB.deleteDatabase("academy-system");
    location.reload();
  });
}
