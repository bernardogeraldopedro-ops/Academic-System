import test from "node:test";
import assert from "node:assert/strict";
import { IDBFactory } from "fake-indexeddb";
import {
  BACKUP_APP_ID,
  BACKUP_VERSION
} from "../src/data/database.js";

const OLD_STORES = [
  "profile", "missions", "subjects", "calendar",
  "focusSessions", "achievements", "xpEvents", "settings"
];
const ALL_STORES = [...OLD_STORES, "activities", "physicalSessions"];
const baseData = {
  profile: [{
    id: "main", name: "Caçador", xp: 725, level: 3, rank: "D", activeDays: ["2026-11-30"]
  }],
  missions: [{
    id: "mission-1", title: "Rever matéria", subject: "Segurança I",
    xp: 25, done: true, dueDate: null
  }],
  subjects: [{ id: "subject-1", name: "Segurança I", progress: 50 }],
  calendar: [{ id: "calendar-1", title: "Avaliação", date: "2026-12-10" }],
  focusSessions: [{ id: "focus-1", minutes: 25, date: "2026-11-30" }],
  achievements: [{ id: "achievement-1", title: "Primeiro passo", unlocked: true }],
  xpEvents: [{
    id: "xp-1", xp: 25, date: "2026-11-30T10:00:00.000Z", source: "mission"
  }],
  settings: [{ id: "theme", value: "dark" }],
  activities: [{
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
    createdAt: "2026-11-30T10:00:00.000Z",
    updatedAt: "2026-11-30T10:00:00.000Z",
    completedAt: null
  }],
  physicalSessions: [{
    id: "physical-1",
    activity: "Caminhada",
    date: "2026-11-30",
    durationMinutes: 30,
    observation: "Ritmo moderado",
    createdAt: "2026-11-30T10:00:00.000Z",
    updatedAt: "2026-11-30T10:00:00.000Z"
  }]
};
const previousDeviceData = {
  ...structuredClone(baseData),
  profile: [{
    id: "main", name: "Dados locais", xp: 999, level: 4, rank: "D", activeDays: []
  }],
  activities: [],
  physicalSessions: [],
  settings: [{ id: "local-setting", value: true }]
};
const v1BackupFixture = {
  appId: "academy-system",
  backupVersion: 1,
  createdAt: "2025-08-14T09:30:00.000Z",
  data: {
    profile: [{
      id: "main", name: "Perfil V1", xp: 150, level: 1, rank: "E", activeDays: []
    }],
    missions: [{
      id: "legacy-mission", title: "Ler apontamentos", subject: "Matemática",
      xp: 25, done: false
    }],
    subjects: [{ id: "legacy-subject", name: "Matemática", progress: 10 }],
    calendar: [{ id: "legacy-event", title: "Teste antigo", date: "2025-09-10" }],
    focusSessions: [{ id: "legacy-focus", minutes: 25, date: "2025-09-01T10:00:00.000Z" }],
    achievements: [{ id: "legacy-achievement", unlocked: true }],
    xpEvents: [{
      id: "legacy-xp", xp: 25, date: "2025-09-01T10:00:00.000Z", source: "mission"
    }],
    settings: [{ id: "legacy-setting", enabled: true }]
  }
};
const v2BackupFixture = {
  appId: "academy-system",
  backupVersion: 2,
  createdAt: "2026-03-20T14:15:00.000Z",
  data: {
    profile: [{
      id: "main", name: "Perfil V2", xp: 300, level: 2, rank: "E", activeDays: ["2026-03-19"]
    }],
    missions: [{
      id: "v2-mission", title: "Rever matéria", subject: "Física",
      xp: 50, done: true, dueDate: "2026-03-25", createdAt: "2026-03-01T09:00:00.000Z"
    }],
    subjects: [{ id: "v2-subject", name: "Física", progress: 40 }],
    calendar: [{ id: "v2-event", title: "Exame", date: "2026-04-02" }],
    focusSessions: [{ id: "v2-focus", minutes: 45, date: "2026-03-20T10:00:00.000Z" }],
    achievements: [],
    xpEvents: [{
      id: "v2-xp", xp: 50, date: "2026-03-20T10:00:00.000Z", source: "mission"
    }],
    settings: [{ id: "v2-setting", value: "compact" }],
    activities: [{
      id: "v2-activity",
      title: "Rever fórmulas",
      category: "academic",
      dueDate: "2026-03-28",
      subjectId: "v2-subject",
      subjectName: "Física",
      priority: "medium",
      status: "planned",
      createdAt: "2026-03-20T10:00:00.000Z",
      updatedAt: "2026-03-20T10:00:00.000Z",
      completedAt: null
    }]
  }
};
let moduleId = 0;

function makeBackup(version, overrides = {}) {
  const storeNames = version === 1 ? OLD_STORES :
    version === 2 ? [...OLD_STORES, "activities"] : ALL_STORES;
  const data = Object.fromEntries(storeNames.map((name) => [
    name,
    structuredClone(baseData[name])
  ]));
  return {
    appId: BACKUP_APP_ID,
    backupVersion: version,
    createdAt: "2026-12-01T10:00:00.000Z",
    data,
    ...overrides
  };
}

async function setup({ initialData = previousDeviceData } = {}) {
  globalThis.indexedDB = new IDBFactory();
  const request = indexedDB.open("academy-system", 4);
  request.onupgradeneeded = () => {
    for (const name of ALL_STORES) {
      request.result.createObjectStore(name, { keyPath: "id" });
      for (const record of initialData[name] || []) {
        request.transaction.objectStore(name).put(structuredClone(record));
      }
    }
  };
  const db = await new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  db.close();

  const database = await import(`../src/data/database.js?backup-test=${++moduleId}`);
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

async function readAllStores(db) {
  return Object.fromEntries(await Promise.all(
    ALL_STORES.map(async (name) => [name, await readAll(db, name)])
  ));
}

test("exporta JSON V3 consistente com as dez stores sem modificar os dados", async () => {
  const { database, connection } = await setup({ initialData: baseData });
  const before = await readAllStores(connection);

  const backup = await database.createBackup();
  const json = JSON.stringify(backup);
  const parsed = JSON.parse(json);

  assert.equal(BACKUP_VERSION, 3);
  assert.equal(parsed.appId, BACKUP_APP_ID);
  assert.equal(parsed.backupVersion, 3);
  assert.ok(Number.isFinite(Date.parse(parsed.createdAt)));
  assert.deepEqual(Object.keys(parsed.data).sort(), ALL_STORES.slice().sort());
  assert.deepEqual(parsed.data, before);
  assert.deepEqual(await readAllStores(connection), before);
  connection.close();
});

test("restaura V1 e limpa activities e physicalSessions com meta padrão", async () => {
  const { database, connection } = await setup();
  const result = await database.restoreBackup(structuredClone(v1BackupFixture), { confirmed: true });

  assert.equal(result.restored, true);
  assert.equal(result.backupVersion, 1);
  for (const name of OLD_STORES) {
    if (name === "settings") continue;
    assert.deepEqual(await readAll(connection, name), v1BackupFixture.data[name]);
  }
  assert.deepEqual(await readAll(connection, "activities"), []);
  assert.deepEqual(await readAll(connection, "physicalSessions"), []);
  assert.deepEqual(
    (await readAll(connection, "settings")).sort((a, b) => a.id.localeCompare(b.id)),
    [...v1BackupFixture.data.settings, { id: "physicalDailyGoal", minutes: 60 }]
      .sort((a, b) => a.id.localeCompare(b.id))
  );
  connection.close();
});

test("restaura V2 e limpa physicalSessions preservando activities", async () => {
  const { database, connection } = await setup();
  await database.restoreBackup(structuredClone(v2BackupFixture), { confirmed: true });

  assert.deepEqual(await readAll(connection, "activities"), v2BackupFixture.data.activities);
  assert.deepEqual(await readAll(connection, "physicalSessions"), []);
  assert.equal(
    (await readAll(connection, "settings")).find((item) => item.id === "physicalDailyGoal").minutes,
    60
  );
  connection.close();
});

test("restaura V3, incluindo sessões físicas e meta personalizada", async () => {
  const { database, connection } = await setup();
  const backup = makeBackup(3);
  backup.data.settings.push({ id: "physicalDailyGoal", minutes: 45 });
  const result = await database.restoreBackup(backup, { confirmed: true });

  assert.equal(result.restored, true);
  const restoredData = await readAllStores(connection);
  for (const storeName of ALL_STORES) {
    const records = restoredData[storeName];
    assert.deepEqual(
      storeName === "settings" ? records.sort((a, b) => a.id.localeCompare(b.id)) : records,
      storeName === "settings"
        ? backup.data[storeName].slice().sort((a, b) => a.id.localeCompare(b.id))
        : backup.data[storeName]
    );
  }
  connection.close();
});

test("restaura meta padrão de 60 quando um backup V3 não a contém", async () => {
  const { database, connection } = await setup();
  await database.restoreBackup(makeBackup(3), { confirmed: true });

  assert.equal(await database.getPhysicalDailyGoal(), 60);
  assert.deepEqual(
    (await readAll(connection, "settings")).sort((a, b) => a.id.localeCompare(b.id)),
    [...baseData.settings, { id: "physicalDailyGoal", minutes: 60 }]
      .sort((a, b) => a.id.localeCompare(b.id))
  );
  connection.close();
});

test("o plano identifica stores e avisa quais ficam vazias nos backups antigos", async () => {
  const { database, connection } = await setup({ initialData: baseData });
  const planV1 = database.getBackupRestorePlan(makeBackup(1));
  const planV2 = database.getBackupRestorePlan(makeBackup(2));

  assert.deepEqual(planV1.emptyStores, ["activities", "physicalSessions"]);
  assert.deepEqual(planV2.emptyStores, ["physicalSessions"]);
  assert.equal(planV1.stores.find((store) => store.name === "activities").count, 0);
  assert.equal(planV2.stores.find((store) => store.name === "activities").count, 1);
  assert.equal(planV1.stores.find((store) => store.name === "settings").count, 2);
  assert.equal(planV1.defaultGoalRequired, true);
  connection.close();
});

test("rejeita JSON inválido, appId errado, versão futura e secções em falta", async () => {
  const { database, connection } = await setup();
  assert.throws(() => database.parseBackup("{invalid"), /JSON válido/);

  const wrongApp = makeBackup(3, { appId: "other-app" });
  assert.throws(() => database.validateBackup(wrongApp), /não pertence/);
  assert.throws(() => database.validateBackup(makeBackup(4)), /incompatível/);

  const missingSection = makeBackup(3);
  delete missingSection.data.physicalSessions;
  assert.throws(() => database.validateBackup(missingSection), /physicalSessions/);
  const unexpectedSection = makeBackup(1);
  unexpectedSection.data.extra = [];
  assert.throws(() => database.validateBackup(unexpectedSection), /Store não permitida/);
  connection.close();
});

test("aceita apenas versões de backup numéricas inteiras 1, 2 e 3", async () => {
  const { database, connection } = await setup();
  for (const backup of [
    v1BackupFixture,
    v2BackupFixture,
    makeBackup(3)
  ]) {
    assert.equal(database.validateBackup(backup), true);
  }

  for (const version of ["1", "2", "3", 1.5, 2.5, -1, 0, 4, null, undefined, NaN]) {
    const backup = makeBackup(3);
    backup.backupVersion = version;
    assert.throws(
      () => database.validateBackup(backup),
      /Versão de backup incompatível/
    );
  }
  connection.close();
});

test("valida tipos das stores antigas sem exigir campos opcionais de missões V1", async () => {
  const { database, connection } = await setup();
  assert.equal(database.validateBackup(v1BackupFixture), true);

  const invalidRecords = [
    ["profile", (record) => { record.xp = "150"; }],
    ["missions", (record) => { record.done = "false"; }],
    ["subjects", (record) => { record.progress = "10"; }],
    ["calendar", (record) => { record.date = "2026-02-31"; }],
    ["focusSessions", (record) => { record.date = "not-a-date"; }],
    ["xpEvents", (record) => { record.source = ""; }]
  ];

  for (const [storeName, change] of invalidRecords) {
    const backup = structuredClone(v1BackupFixture);
    change(backup.data[storeName][0]);
    assert.throws(() => database.validateBackup(backup), undefined, storeName);
  }
  connection.close();
});

test("rejeita datas impossíveis em activities e physicalSessions antes de abrir transacção de escrita", async () => {
  const { database, connection } = await setup();
  const before = await readAllStores(connection);
  const originalTransaction = connection.transaction.bind(connection);
  let writeTransactions = 0;
  connection.transaction = (...args) => {
    if (args[1] === "readwrite") writeTransactions++;
    return originalTransaction(...args);
  };

  const invalidActivityDate = makeBackup(3);
  invalidActivityDate.data.activities[0].dueDate = "2026-02-31";
  await assert.rejects(
    database.restoreBackup(invalidActivityDate, { confirmed: true })
  );
  assert.equal(writeTransactions, 0);

  const invalidPhysicalSessionDate = makeBackup(3);
  invalidPhysicalSessionDate.data.physicalSessions[0].date = "2026-02-31";
  await assert.rejects(
    database.restoreBackup(invalidPhysicalSessionDate, { confirmed: true })
  );
  assert.equal(writeTransactions, 0);
  assert.deepEqual(await readAllStores(connection), before);
  connection.close();
});

test("rejeita IDs duplicados, sessões inválidas e disciplinas inconsistentes", async () => {
  const { database, connection } = await setup();
  const duplicate = makeBackup(3);
  duplicate.data.calendar.push({ ...duplicate.data.calendar[0] });
  assert.throws(() => database.validateBackup(duplicate), /IDs duplicados/);

  const invalidSession = makeBackup(3);
  invalidSession.data.physicalSessions[0].durationMinutes = 0;
  assert.throws(() => database.validateBackup(invalidSession));

  const invalidSubject = makeBackup(2);
  invalidSubject.data.activities[0].subjectName = "Outra disciplina";
  assert.throws(() => database.validateBackup(invalidSubject));
  connection.close();
});

test("rejeita meta diária inválida antes da restauração", async () => {
  const { database, connection } = await setup();
  for (const minutes of [0, -1, 1.5]) {
    const backup = makeBackup(3);
    backup.data.settings.push({ id: "physicalDailyGoal", minutes });
    assert.throws(() => database.validateBackup(backup), /meta física diária/);
  }
  connection.close();
});

test("cancelar restauração preserva todos os dados actuais", async () => {
  const { database, connection } = await setup();
  const before = await readAllStores(connection);

  const result = await database.restoreBackup(makeBackup(3));

  assert.deepEqual(result, { restored: false, cancelled: true });
  assert.deepEqual(await readAllStores(connection), before);
  connection.close();
});

test("falha durante escrita executa rollback integral das dez stores", async () => {
  const { database, connection } = await setup();
  const before = await readAllStores(connection);
  const backup = makeBackup(3);
  backup.data.settings.push({ id: "not-cloneable", value: () => {} });

  await assert.rejects(database.restoreBackup(backup, { confirmed: true }));
  assert.deepEqual(await readAllStores(connection), before);
  connection.close();
});

test("falha assíncrona de request aborta transacção e reverte as dez stores", async () => {
  const { database, connection } = await setup();
  const before = await readAllStores(connection);
  const originalTransaction = connection.transaction.bind(connection);
  let restoreTransaction;
  let injected = false;
  connection.transaction = (...args) => {
    const transaction = originalTransaction(...args);
    if (args[1] !== "readwrite" || !Array.isArray(args[0]) ||
        args[0].length !== ALL_STORES.length) {
      return transaction;
    }

    restoreTransaction = transaction;
    const originalObjectStore = transaction.objectStore.bind(transaction);
    transaction.objectStore = (storeName) => {
      const store = originalObjectStore(storeName);
      if (storeName !== "settings") return store;
      return new Proxy(store, {
        get(target, property) {
          if (property === "put") {
            return (record) => {
              const request = target.put(record);
              if (!injected) {
                injected = true;
                target.add(record);
              }
              return request;
            };
          }
          const value = Reflect.get(target, property, target);
          return typeof value === "function" ? value.bind(target) : value;
        }
      });
    };
    return transaction;
  };

  await assert.rejects(database.restoreBackup(makeBackup(3), { confirmed: true }));
  assert.equal(injected, true);
  assert.ok(restoreTransaction.error);
  assert.equal(restoreTransaction.error.name, "ConstraintError");
  assert.deepEqual(await readAllStores(connection), before);
  connection.close();
});

test("restauração repetida substitui sem duplicar e persiste após reabertura", async () => {
  const { database, connection } = await setup();
  const backup = makeBackup(3);
  backup.data.settings.push({ id: "physicalDailyGoal", minutes: 90 });
  await database.restoreBackup(backup, { confirmed: true });
  await database.restoreBackup(backup, { confirmed: true });
  connection.close();

  const reopened = await import(`../src/data/database.js?backup-test=${++moduleId}`);
  const reopenedConnection = await reopened.initDatabase();

  assert.equal(reopenedConnection.version, 4);
  const restoredData = await readAllStores(reopenedConnection);
  for (const storeName of ALL_STORES) {
    const records = restoredData[storeName];
    assert.deepEqual(
      storeName === "settings" ? records.sort((a, b) => a.id.localeCompare(b.id)) : records,
      storeName === "settings"
        ? backup.data[storeName].slice().sort((a, b) => a.id.localeCompare(b.id))
        : backup.data[storeName]
    );
  }
  reopenedConnection.close();
});
