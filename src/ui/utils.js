import { getAll, put } from "../data/database.js";
import { isValidAvatarDataUrl } from "../domain/avatar.js";
import { getProgression } from "../domain/progression.js";

export function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (character) =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[character]
  );
}

export function getProfileInitial(profile) {
  const name = typeof profile?.name === "string" ? profile.name.trim() : "";
  return Array.from(name || "A")[0].toLocaleUpperCase();
}

export function getProfileAvatarContent(profile) {
  if (isValidAvatarDataUrl(profile?.avatarDataUrl)) {
    return `<img src="${escapeHtml(profile.avatarDataUrl)}" alt="Fotografia de ${escapeHtml(profile.name || "perfil")}">`;
  }
  return `<span class="avatar-initial" aria-hidden="true">${escapeHtml(getProfileInitial(profile))}</span>`;
}

export function syncProfileAvatarElements(profile) {
  document.querySelectorAll(".user-avatar-content").forEach((element) => {
    element.innerHTML = getProfileAvatarContent(profile);
  });
}

export function notifyProfileAvatarChanged(profile) {
  window.dispatchEvent(new CustomEvent("academy:profile-avatar-changed", {
    detail: profile
  }));
}

export function getLocalDateString(date = new Date()) {
  const year = String(date.getFullYear()).padStart(4, "0");
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export async function refreshHeader() {
  const [profile] = await getAll("profile");
  if (!profile) return;
  const progression = getProgression(profile.xp);
  const level = document.querySelector("#header-level");
  const rank = document.querySelector("#header-rank");
  if (level) level.textContent = `NÍVEL ${progression.level}`;
  if (rank) rank.textContent = progression.rank;
  profile.level = progression.level;
  await put("profile", profile);
}
