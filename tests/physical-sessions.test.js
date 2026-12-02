import test from "node:test";
import assert from "node:assert/strict";
import { IDBFactory } from "fake-indexeddb";
import {
  calculateDailyPhysicalMinutes,
  calculateDailyPhysicalProgress
} from "../src/domain/physical-sessions.js";

const STORE_NAMES = [
  "profile", "missions", "subjects", "calendar",
  "focusSessions", "achievements", "xpEvents", "settings",
  "activities", "physicalSessions"
];
let moduleId = 0;

const profile = {
  id: "main", name: "Caçador", xp: 300, level: 2, rank: "E", activeDays: []
};
const xpEvent = { id: "xp-existing", xp: 25, date: "2026-11-30", source: "mission" };
const activity = {
  id: "activity-existing",
  title: "Estudar",
  category: "academic",
  dueDate: null,
  subjectId: null,
  subjectName: null,
  priority: "medium",
  status: "planned",
  createdAt: "2026-11-30T10:00:00.000Z",
  updatedAt: "2026-11-30T10:00:00.000Z",
  completedAt: null
};
const mission = {
  id: "mission-existing", title: "Estudar", subject: "Segurança I",
  xp: 25, done: false, dueDate: null
};

async function setup({ settings = [] } = {}) {
  globalThis.indexedDB = new IDBFactory();
  const request = indexedDB.open("academy-system", 4);
  request.onupgradeneeded = () => {
    for (const name of STORE_NAMES) {
      request.result.createObjectStore(name, { keyPath: "id" });
    }
    request.transaction.objectStore("profile").put(profile);
    request.transaction.objectStore("xpEvents").put(xpEvent);
    request.transaction.objectStore("activities").put(activity);
    request.transaction.objectStore("missions").put(mission);
    for (const setting of settings) request.transaction.objectStore("settings").put(setting);
  };
  const db = await new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  db.close();

  const database = await import(`../src/data/database.js?physical-test=${++moduleId}`);
  const connection = await database.initDatabase();
  return { database, connection };
}

function readAll(db, storeName) {
  return new Promise((resolve, reject) => {
    const request = db.transaction(storeName, "readonly").objectStore(storeName).getAll();
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

function session(overrides = {}) {
  return {
    activity: "Caminhada",
    date: "2026-11-30",
    durationMinutes: 30,
    observation: "Ritmo moderado",
    ...overrides
  };
}

test("cria sessões válidas, permite várias no mesmo dia e gera ID", async () => {
  const { database, connection } = await setup();
  const first = await database.createPhysicalSession(session());
  const second = await database.createPhysicalSession(session({ durationMinutes: 20 }));
  const generated = await database.createPhysicalSession(session({ id: undefined }));

  assert.ok(first.id);
  assert.ok(first.createdAt);
  assert.equal(first.updatedAt, first.createdAt);
  assert.equal(second.date, first.date);
  assert.notEqual(generated.id, first.id);
  assert.equal((await database.getPhysicalSessionsByDate(first.date)).length, 3);
  connection.close();
});

test("rejeita actividade, data, duração e campos inválidos", async () => {
  const { database, connection } = await setup();
  const invalidRecords = [
    session({ activity: "" }),
    session({ date: "2026-02-31" }),
    session({ durationMinutes: 0 }),
    session({ durationMinutes: -1 }),
    session({ durationMinutes: 1.5 }),
    session({ xp: 20 }),
    session({ subjectId: "subject-1" })
  ];

  for (const record of invalidRecords) {
    await assert.rejects(database.createPhysicalSession(record));
  }
  assert.deepEqual(await database.getPhysicalSessions(), []);
  connection.close();
});

test("consulta por ID, lista, data, histórico ordenado e intervalo inclusivo", async () => {
  const { database, connection } = await setup();
  const later = await database.createPhysicalSession(session({
    id: "later", date: "2026-12-02", durationMinutes: 10
  }));
  const first = await database.createPhysicalSession(session({
    id: "first", date: "2026-11-30", durationMinutes: 30
  }));
  const second = await database.createPhysicalSession(session({
    id: "second", date: "2026-11-30", durationMinutes: 20
  }));

  assert.deepEqual(await database.getPhysicalSessionById("first"), first);
  assert.equal(await database.getPhysicalSessionById("missing"), undefined);
  assert.equal((await database.getPhysicalSessions()).length, 3);
  assert.deepEqual(
    (await database.getPhysicalSessionsByDate("2026-11-30")).map((item) => item.id).sort(),
    ["first", "second"]
  );
  assert.deepEqual(
    (await database.getPhysicalSessionHistory()).map((item) => item.id),
    ["first", "second", "later"]
  );
  assert.deepEqual(
    (await database.getPhysicalSessionsByDateRange("2026-11-30", "2026-12-02"))
      .map((item) => item.id),
    ["first", "second", "later"]
  );
  await assert.rejects(
    database.getPhysicalSessionsByDateRange("2026-12-02", "2026-11-30"),
    /startDate/
  );
  connection.close();
});

test("edita sessão, preserva ID e createdAt, actualiza updatedAt e rejeita alteração inválida", async () => {
  const { database, connection } = await setup();
  const created = await database.createPhysicalSession(session());
  const edited = await database.updatePhysicalSession(created.id, {
    activity: "Caminhada rápida",
    durationMinutes: 45
  });

  assert.equal(edited.id, created.id);
  assert.equal(edited.activity, "Caminhada rápida");
  assert.equal(edited.durationMinutes, 45);
  assert.equal(edited.createdAt, created.createdAt);
  assert.ok(Date.parse(edited.updatedAt) > Date.parse(created.updatedAt));
  await assert.rejects(database.updatePhysicalSession(created.id, { durationMinutes: 0 }));
  await assert.rejects(database.updatePhysicalSession(created.id, { id: "other" }));
  await assert.rejects(database.updatePhysicalSession("missing", { activity: "Correr" }));
  assert.deepEqual(await database.getPhysicalSessionById(created.id), edited);
  connection.close();
});

test("remove sessão e rejeita ID inexistente sem alterar outras stores", async () => {
  const { database, connection } = await setup();
  const profileBefore = await readAll(connection, "profile");
  const xpBefore = await readAll(connection, "xpEvents");
  const activitiesBefore = await readAll(connection, "activities");
  const missionsBefore = await readAll(connection, "missions");
  const created = await database.createPhysicalSession(session());

  assert.deepEqual(await database.deletePhysicalSession(created.id), {
    deleted: true,
    id: created.id
  });
  await assert.rejects(database.deletePhysicalSession("missing"), /Sessão física não encontrada/);
  assert.deepEqual(await database.getPhysicalSessions(), []);
  assert.deepEqual(await readAll(connection, "profile"), profileBefore);
  assert.deepEqual(await readAll(connection, "xpEvents"), xpBefore);
  assert.deepEqual(await readAll(connection, "activities"), activitiesBefore);
  assert.deepEqual(await readAll(connection, "missions"), missionsBefore);
  connection.close();
});

test("calcula total, progresso e meta atingida sem alterar sessões", async () => {
  const { database, connection } = await setup();
  await database.createPhysicalSession(session({ id: "first", durationMinutes: 20 }));
  await database.createPhysicalSession(session({ id: "second", durationMinutes: 30 }));
  await database.createPhysicalSession(session({
    id: "other-day", date: "2026-12-01", durationMinutes: 90
  }));
  const before = await database.getPhysicalSessions();

  assert.equal(calculateDailyPhysicalMinutes(before, "2026-11-30"), 50);
  assert.deepEqual(calculateDailyPhysicalProgress(before, "2026-11-30", 60), {
    date: "2026-11-30",
    totalMinutes: 50,
    goalMinutes: 60,
    progressPercent: 83.33,
    goalReached: false
  });
  assert.equal(calculateDailyPhysicalProgress(before, "2026-12-01", 60).goalReached, true);
  assert.equal(calculateDailyPhysicalProgress(before, "2026-12-01", 60).progressPercent, 100);
  assert.deepEqual(await database.getPhysicalSessions(), before);
  assert.throws(() => calculateDailyPhysicalMinutes(before, "2026-02-31"));
  assert.throws(() => calculateDailyPhysicalProgress(before, "2026-11-30", 0));
  connection.close();
});

test("meta usa 60 por defeito, guarda valor personalizado e preserva outras definições e sessões", async () => {
  const settings = [
    { id: "theme", value: "dark" },
    { id: "notifications", enabled: true }
  ];
  const { database, connection } = await setup({ settings });
  assert.equal(await database.getPhysicalDailyGoal(), 60);
  const created = await database.createPhysicalSession(session());

  for (const invalid of [0, -1, 1.5]) {
    await assert.rejects(database.setPhysicalDailyGoal(invalid));
  }
  assert.equal(await database.setPhysicalDailyGoal(45), 45);
  assert.equal(await database.getPhysicalDailyGoal(), 45);
  assert.deepEqual(
    (await readAll(connection, "settings")).sort((first, second) => first.id.localeCompare(second.id)),
    [...settings, { id: "physicalDailyGoal", minutes: 45 }]
      .sort((first, second) => first.id.localeCompare(second.id))
  );
  assert.deepEqual(await database.getPhysicalSessionById(created.id), created);
  connection.close();
});

test("sessões e meta persistem após reabrir sem introduzir XP ou alterar dados antigos", async () => {
  const { database, connection } = await setup();
  const created = await database.createPhysicalSession(session());
  await database.setPhysicalDailyGoal(75);
  const profileBefore = await readAll(connection, "profile");
  const xpBefore = await readAll(connection, "xpEvents");
  const activitiesBefore = await readAll(connection, "activities");
  const missionsBefore = await readAll(connection, "missions");
  connection.close();

  const reopened = await import(`../src/data/database.js?physical-test=${++moduleId}`);
  const reopenedConnection = await reopened.initDatabase();

  assert.equal(reopenedConnection.version, 4);
  assert.deepEqual(await reopened.getPhysicalSessionById(created.id), created);
  assert.equal(await reopened.getPhysicalDailyGoal(), 75);
  assert.deepEqual(await readAll(reopenedConnection, "profile"), profileBefore);
  assert.deepEqual(await readAll(reopenedConnection, "xpEvents"), xpBefore);
  assert.deepEqual(await readAll(reopenedConnection, "activities"), activitiesBefore);
  assert.deepEqual(await readAll(reopenedConnection, "missions"), missionsBefore);
  reopenedConnection.close();
});
