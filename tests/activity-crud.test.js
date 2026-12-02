import test from "node:test";
import assert from "node:assert/strict";
import { IDBFactory } from "fake-indexeddb";
import { isActivityOverdue } from "../src/domain/activities.js";

const STORE_NAMES = [
  "profile", "missions", "subjects", "calendar",
  "focusSessions", "achievements", "xpEvents", "settings",
  "activities", "physicalSessions"
];
let moduleId = 0;

const subjects = [
  { id: "subject-1", name: "Segurança I", progress: 10 },
  { id: "subject-2", name: "Multimédia", progress: 20 }
];

function activity(overrides = {}) {
  return {
    id: "activity-1",
    title: "Estudar conceitos",
    description: "Rever apontamentos",
    category: "academic",
    dueDate: "2026-12-10",
    subjectId: "subject-1",
    subjectName: "Segurança I",
    priority: "high",
    status: "planned",
    durationMinutes: 60,
    ...overrides
  };
}

async function setup() {
  globalThis.indexedDB = new IDBFactory();
  const request = indexedDB.open("academy-system", 4);
  request.onupgradeneeded = () => {
    for (const name of STORE_NAMES) {
      request.result.createObjectStore(name, { keyPath: "id" });
    }
    request.transaction.objectStore("subjects").put(subjects[0]);
    request.transaction.objectStore("subjects").put(subjects[1]);
    request.transaction.objectStore("profile").put({
      id: "main", name: "Caçador", xp: 300, level: 2, rank: "E", activeDays: []
    });
    request.transaction.objectStore("xpEvents").put({
      id: "xp-existing", xp: 25, date: "2026-11-30", source: "mission"
    });
  };
  const db = await new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  db.close();

  const database = await import(`../src/data/database.js?activity-test=${++moduleId}`);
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

test("cria actividades académicas, físicas, pessoais e de recuperação", async () => {
  const { database, connection } = await setup();
  const records = [
    activity(),
    activity({
      id: "physical-1", category: "physical", subjectId: null, subjectName: null
    }),
    activity({
      id: "personal-1", category: "personal", subjectId: null, subjectName: null
    }),
    activity({
      id: "recovery-1", category: "recovery", subjectId: null, subjectName: null
    })
  ];

  for (const record of records) {
    const created = await database.createActivity(record);
    assert.equal(created.id, record.id);
    assert.ok(created.createdAt);
    assert.equal(created.updatedAt, created.createdAt);
    assert.equal(created.completedAt, null);
    assert.equal(await database.getActivityById(record.id).then(Boolean), true);
  }

  const generated = await database.createActivity(activity({ id: undefined }));
  assert.ok(generated.id);
  assert.equal((await database.getActivities()).length, 5);
  connection.close();
});

test("rejeita dados inválidos e não substitui registos existentes", async () => {
  const { database, connection } = await setup();
  const original = await database.createActivity(activity());

  const invalidRecords = [
    activity({ id: "bad-title", title: " " }),
    activity({ id: "bad-category", category: "other" }),
    activity({ id: "bad-priority", priority: "urgent" }),
    activity({ id: "bad-status", status: "done" }),
    activity({ id: "bad-subject", subjectId: "missing", subjectName: "Inexistente" }),
    activity({ id: "bad-name", subjectName: "Outra disciplina" }),
    activity({
      id: "bad-category-subject", category: "physical",
      subjectId: "subject-1", subjectName: "Segurança I"
    }),
    activity({ id: "bad-xp", xp: 100 })
  ];

  for (const invalid of invalidRecords) {
    await assert.rejects(database.createActivity(invalid));
  }
  await assert.rejects(database.createActivity({ ...activity(), title: "Inválida" }));
  assert.deepEqual(await database.getActivityById(original.id), original);
  assert.equal((await database.getActivities()).length, 1);
  connection.close();
});

test("consulta por ID, lista, categoria, estado e disciplina", async () => {
  const { database, connection } = await setup();
  await database.createActivity(activity());
  await database.createActivity(activity({
    id: "academic-2", subjectId: "subject-2", subjectName: "Multimédia",
    status: "in_progress"
  }));
  await database.createActivity(activity({
    id: "personal-1", category: "personal", subjectId: null, subjectName: null,
    status: "in_progress"
  }));

  assert.equal((await database.getActivityById("academic-2")).subjectName, "Multimédia");
  assert.equal(await database.getActivityById("missing"), undefined);
  assert.equal((await database.getActivities()).length, 3);
  assert.deepEqual(
    (await database.getActivitiesByCategory("personal")).map((item) => item.id),
    ["personal-1"]
  );
  assert.deepEqual(
    (await database.getActivitiesByStatus("in_progress")).map((item) => item.id).sort(),
    ["academic-2", "personal-1"]
  );
  assert.deepEqual(
    (await database.getActivitiesBySubject("subject-1")).map((item) => item.id),
    ["activity-1"]
  );
  connection.close();
});

test("edita campos, preserva createdAt e gere transições do estado", async () => {
  const { database, connection } = await setup();
  const created = await database.createActivity(activity());
  const edited = await database.updateActivity(created.id, { title: "Novo título" });

  assert.equal(edited.title, "Novo título");
  assert.equal(edited.createdAt, created.createdAt);
  assert.ok(Date.parse(edited.updatedAt) > Date.parse(created.updatedAt));
  assert.equal(edited.completedAt, null);

  const completed = await database.updateActivity(created.id, { status: "completed" });
  assert.ok(completed.completedAt);
  assert.equal(completed.completedAt, completed.updatedAt);
  const completedAt = completed.completedAt;

  const stillCompleted = await database.updateActivity(created.id, { description: "Concluída" });
  assert.equal(stillCompleted.completedAt, completedAt);

  const reopened = await database.updateActivity(created.id, { status: "in_progress" });
  assert.equal(reopened.completedAt, null);
  assert.equal(reopened.createdAt, created.createdAt);
  await assert.rejects(database.updateActivity(created.id, { title: "" }));
  await assert.rejects(database.updateActivity("missing", { title: "Não existe" }), /Actividade não encontrada/);
  await assert.rejects(database.updateActivity(created.id, { xp: 100 }), /não é um campo editável/);
  assert.equal((await database.getActivityById(created.id)).title, "Novo título");
  connection.close();
});

test("remove actividades sem afectar missões ou XP e rejeita ID inexistente", async () => {
  const { database, connection } = await setup();
  const profileBefore = await readAll(connection, "profile");
  const xpBefore = await readAll(connection, "xpEvents");
  const missionsBefore = await readAll(connection, "missions");
  const created = await database.createActivity(activity());
  await database.updateActivity(created.id, { status: "completed" });

  assert.deepEqual(await database.deleteActivity(created.id), {
    deleted: true,
    id: created.id
  });
  await assert.rejects(database.deleteActivity("missing"), /Actividade não encontrada/);
  assert.deepEqual(await database.getActivities(), []);
  assert.deepEqual(await readAll(connection, "profile"), profileBefore);
  assert.deepEqual(await readAll(connection, "xpEvents"), xpBefore);
  assert.deepEqual(await readAll(connection, "missions"), missionsBefore);
  connection.close();
});

test("mantém as actividades após fechar e reabrir a ligação IndexedDB", async () => {
  const { database, connection } = await setup();
  const created = await database.createActivity(activity());
  connection.close();

  const reopened = await import(`../src/data/database.js?activity-test=${++moduleId}`);
  const reopenedConnection = await reopened.initDatabase();

  assert.deepEqual(await reopened.getActivityById(created.id), created);
  assert.equal(reopenedConnection.version, 4);
  reopenedConnection.close();
});

test("calcula overdue por data local e exclui estados sem vencimento", () => {
  const overdue = activity({ dueDate: "2026-11-29" });
  assert.equal(isActivityOverdue(overdue, "2026-11-30"), true);
  assert.equal(isActivityOverdue(activity({ dueDate: "2026-11-30" }), "2026-11-30"), false);
  assert.equal(isActivityOverdue({ ...overdue, status: "completed" }, "2026-11-30"), false);
  assert.equal(isActivityOverdue({ ...overdue, status: "cancelled" }, "2026-11-30"), false);
  assert.equal(isActivityOverdue({ ...overdue, dueDate: null }, "2026-11-30"), false);
  assert.equal(isActivityOverdue(overdue, "invalid-date"), false);
});
