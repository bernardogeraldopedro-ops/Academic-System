import test from "node:test";
import assert from "node:assert/strict";
import { IDBFactory } from "fake-indexeddb";

const OLD_STORES = [
  "profile", "missions", "subjects", "calendar",
  "focusSessions", "achievements", "xpEvents", "settings"
];
const ALL_STORES = [...OLD_STORES, "activities", "physicalSessions"];
const oldData = {
  profile: [{
    id: "main",
    name: "Caçador",
    xp: 725,
    level: 3,
    rank: "D",
    activeDays: ["2026-11-30"]
  }],
  missions: [{
    id: "mission-1",
    title: "Rever matéria",
    subject: "Segurança I",
    xp: 25,
    done: true,
    dueDate: null
  }],
  subjects: [
    "Segurança I",
    "Linguagem de Programação VII",
    "Engenharia de Software I",
    "Gestão de Conhecimento",
    "Administração de Bases de Dados I",
    "Multimédia",
    "Computação de Sistemas Distribuídos I",
    "Comércio Electrónico",
    "M.I.C I"
  ].map((name, index) => ({
    id: `subject-${index + 1}`,
    name,
    progress: index * 10
  })),
  calendar: [{ id: "event-1", title: "Avaliação", date: "2026-12-10" }],
  focusSessions: [{ id: "focus-1", minutes: 25, date: "2026-11-30" }],
  achievements: [{ id: "achievement-1", unlockedAt: "2026-11-30" }],
  xpEvents: [{ id: "xp-1", xp: 25, date: "2026-11-30", source: "mission" }],
  settings: [{ id: "theme", value: "dark" }]
};

let databaseModuleId = 0;

function resetIndexedDB() {
  globalThis.indexedDB = new IDBFactory();
  globalThis.localStorage = { getItem: () => null };
}

function openDatabase(name, version, onUpgrade) {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(name, version);
    request.onupgradeneeded = (event) => onUpgrade?.(request.result, event, request.transaction);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

function readStore(db, storeName) {
  return new Promise((resolve, reject) => {
    const request = db.transaction(storeName, "readonly").objectStore(storeName).getAll();
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function loadDatabaseModule() {
  return import(`../src/data/database.js?migration-test=${++databaseModuleId}`);
}

async function seedVersionTwoDatabase() {
  const db = await openDatabase("academy-system", 2, (upgradeDb, event, transaction) => {
    for (const storeName of OLD_STORES) {
      upgradeDb.createObjectStore(storeName, { keyPath: "id" });
    }
    for (const [storeName, records] of Object.entries(oldData)) {
      const store = transaction.objectStore(storeName);
      for (const record of records) store.put(record);
    }
  });
  db.close();
}

test("instalação nova cria as dez stores com keyPath id", async () => {
  resetIndexedDB();
  const { initDatabase } = await loadDatabaseModule();

  const db = await initDatabase();

  assert.equal(db.version, 4);
  assert.deepEqual(Array.from(db.objectStoreNames).sort(), ALL_STORES.slice().sort());
  for (const storeName of ["activities", "physicalSessions"]) {
    assert.equal(db.transaction(storeName).objectStore(storeName).keyPath, "id");
    assert.deepEqual(await readStore(db, storeName), []);
  }
  db.close();
});

test("migra diretamente v2 para v4 e preserva todos os dados ao inicializar e reabrir", async () => {
  resetIndexedDB();
  await seedVersionTwoDatabase();

  const { initDatabase, migrateLegacyData, initializeDefaults } = await loadDatabaseModule();
  let db = await initDatabase();

  assert.equal(db.version, 4);
  assert.deepEqual(Array.from(db.objectStoreNames).sort(), ALL_STORES.slice().sort());
  await migrateLegacyData();
  const migratedData = Object.fromEntries(
    await Promise.all(OLD_STORES.map(async (storeName) => [
      storeName,
      await readStore(db, storeName)
    ]))
  );
  assert.deepEqual(migratedData, oldData);
  assert.deepEqual(await readStore(db, "activities"), []);
  assert.deepEqual(await readStore(db, "physicalSessions"), []);

  await initializeDefaults();
  await initializeDefaults();
  assert.deepEqual(await readStore(db, "profile"), oldData.profile);
  assert.deepEqual(await readStore(db, "subjects"), oldData.subjects);
  assert.deepEqual(await readStore(db, "xpEvents"), oldData.xpEvents);
  assert.deepEqual(await readStore(db, "settings"), oldData.settings);

  db.close();
  const reopenedModule = await loadDatabaseModule();
  const reopenedDb = await reopenedModule.initDatabase();
  await reopenedModule.migrateLegacyData();
  await reopenedModule.initializeDefaults();

  assert.equal(reopenedDb.version, 4);
  assert.deepEqual(Array.from(reopenedDb.objectStoreNames).sort(), ALL_STORES.slice().sort());
  for (const storeName of OLD_STORES) {
    assert.deepEqual(await readStore(reopenedDb, storeName), oldData[storeName]);
  }
  assert.deepEqual(await readStore(reopenedDb, "activities"), []);
  assert.deepEqual(await readStore(reopenedDb, "physicalSessions"), []);
  reopenedDb.close();
});
