import test from "node:test";
import assert from "node:assert/strict";
import { IDBFactory } from "fake-indexeddb";
import {
  isValidAvatarDataUrl,
  MAX_AVATAR_FILE_SIZE,
  validateAvatarFile
} from "../src/domain/avatar.js";

const STORES = [
  "profile", "missions", "subjects", "calendar", "focusSessions",
  "achievements", "xpEvents", "settings", "activities", "physicalSessions"
];
const profile = {
  id: "main",
  name: "Caçador",
  xp: 725,
  level: 3,
  rank: "D",
  activeDays: ["2026-11-30"]
};
const jpegBytes = Uint8Array.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x04, 0xff, 0xd9]);
const avatarDataUrl = `data:image/jpeg;base64,${Buffer.from(jpegBytes).toString("base64")}`;
let moduleId = 0;

function makeFile({ type = "image/jpeg", size = jpegBytes.byteLength, bytes = jpegBytes } = {}) {
  return {
    type,
    size,
    arrayBuffer: async () => bytes.slice().buffer
  };
}

async function setup() {
  globalThis.indexedDB = new IDBFactory();
  const database = await import(`../src/data/database.js?avatar-test=${++moduleId}`);
  const connection = await database.initDatabase();
  await database.put("profile", structuredClone(profile));
  return { database, connection };
}

function emptyBackup(version) {
  const names = version === 1 ? STORES.slice(0, 8) :
    version === 2 ? [...STORES.slice(0, 8), "activities"] : STORES;
  return {
    appId: "academy-system",
    backupVersion: version,
    createdAt: "2026-12-01T10:00:00.000Z",
    data: Object.fromEntries(names.map((name) => [name, name === "profile"
      ? [structuredClone(profile)]
      : []]))
  };
}

test("valida formato real JPEG e rejeita MIME falso, formato e ficheiro acima de 5 MB", async () => {
  assert.equal(await validateAvatarFile(makeFile()), "image/jpeg");
  await assert.rejects(
    validateAvatarFile(makeFile({ type: "image/png" })),
    /conteúdo do ficheiro/
  );
  await assert.rejects(
    validateAvatarFile(makeFile({ type: "image/gif" })),
    /Formato não suportado/
  );
  await assert.rejects(
    validateAvatarFile(makeFile({ size: MAX_AVATAR_FILE_SIZE + 1 })),
    /não pode exceder 5 MB/
  );
});

test("verifica data URL de imagem antes de aceitar o avatar", () => {
  assert.equal(isValidAvatarDataUrl(avatarDataUrl), true);
  assert.equal(isValidAvatarDataUrl("data:image/jpeg;base64,Zm9v"), false);
  assert.equal(isValidAvatarDataUrl("https://example.invalid/avatar.jpg"), false);
});

test("guarda, substitui, remove e persiste avatar sem substituir outros campos do perfil", async () => {
  const { database, connection } = await setup();
  const firstProfile = await database.updateProfileAvatar(avatarDataUrl);
  assert.equal(firstProfile.avatarDataUrl, avatarDataUrl);
  assert.equal(firstProfile.name, profile.name);
  assert.equal(firstProfile.xp, profile.xp);
  assert.equal(firstProfile.level, profile.level);
  assert.equal(firstProfile.rank, profile.rank);
  assert.deepEqual(firstProfile.activeDays, profile.activeDays);

  const replacement = `${avatarDataUrl.slice(0, -4)}AA==`;
  assert.equal(isValidAvatarDataUrl(replacement), false);
  const replacementDataUrl = `data:image/jpeg;base64,${Buffer.from([
    0xff, 0xd8, 0xff, 0xe1, 0x00, 0x05, 0x01, 0xff, 0xd9
  ]).toString("base64")}`;
  assert.equal(isValidAvatarDataUrl(replacementDataUrl), true);
  await database.updateProfileAvatar(replacementDataUrl);
  assert.equal((await database.getAll("profile"))[0].avatarDataUrl, replacementDataUrl);

  connection.close();
  const reopened = await import(`../src/data/database.js?avatar-reopen=${++moduleId}`);
  assert.equal((await reopened.getAll("profile"))[0].avatarDataUrl, replacementDataUrl);
  await reopened.updateProfileAvatar(null);
  const savedProfile = (await reopened.getAll("profile"))[0];
  assert.equal(Object.hasOwn(savedProfile, "avatarDataUrl"), false);
  assert.equal(savedProfile.xp, profile.xp);
  assert.equal(savedProfile.name, profile.name);
  (await reopened.initDatabase()).close();
});

test("V3 exporta e restaura avatar, backups V1/V2/V3 antigos continuam válidos", async () => {
  const { database, connection } = await setup();
  await database.updateProfileAvatar(avatarDataUrl);
  const backup = await database.createBackup();
  assert.equal(backup.backupVersion, 3);
  assert.equal(backup.data.profile[0].avatarDataUrl, avatarDataUrl);

  await database.updateProfileAvatar(null);
  await database.restoreBackup(backup, { confirmed: true });
  assert.equal((await database.getAll("profile"))[0].avatarDataUrl, avatarDataUrl);

  for (const version of [1, 2, 3]) {
    assert.equal(database.validateBackup(emptyBackup(version)), true);
  }
  connection.close();
});

test("rejeita avatar inválido no backup antes de alterar os dados existentes", async () => {
  const { database, connection } = await setup();
  const backup = emptyBackup(3);
  backup.data.profile[0].avatarDataUrl = "data:image/jpeg;base64,Zm9v";
  await assert.rejects(
    database.restoreBackup(backup, { confirmed: true }),
    /fotografia do perfil no backup é inválida/
  );
  assert.deepEqual(await database.getAll("profile"), [profile]);
  connection.close();
});

test("o mesmo helper apresenta imagem ou inicial de fallback", async () => {
  const { getProfileAvatarContent } = await import("../src/ui/utils.js");
  assert.match(getProfileAvatarContent(profile), />C</);
  assert.match(getProfileAvatarContent({ ...profile, avatarDataUrl }), /<img[^>]+alt="Fotografia de Caçador"/);
});
