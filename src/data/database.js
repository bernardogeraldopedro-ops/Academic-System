import {
  isRealCalendarDate,
  isValidIsoTimestamp,
  validateActivity,
  validateActivityList,
  validateCalendarDate,
  validatePhysicalSession,
  validatePhysicalSessionList,
  validatePositiveInteger,
  validateRequiredId
} from "../domain/contracts.js";
import { isValidAvatarDataUrl } from "../domain/avatar.js";

let dbPromise;

export function initDatabase() {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    const request = indexedDB.open("academy-system", 4);
    request.onupgradeneeded = () => {
      const db = request.result;
      const stores = ["profile", "missions", "subjects", "calendar", "focusSessions", "achievements", "xpEvents", "settings"];
      stores.forEach((name) => {
        if (!db.objectStoreNames.contains(name)) db.createObjectStore(name, { keyPath: "id" });
      });
      ["activities", "physicalSessions"].forEach((name) => {
        if (!db.objectStoreNames.contains(name)) db.createObjectStore(name, { keyPath: "id" });
      });
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  return dbPromise;
}

export async function execute(storeName, mode, operation) {
  const db = await initDatabase();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(storeName, mode);
    const store = transaction.objectStore(storeName);
    let request;
    try {
      request = operation(store);
    } catch (error) {
      reject(error);
      return;
    }
    transaction.oncomplete = () => resolve(request && "result" in request ? request.result : undefined);
    transaction.onerror = () => reject(transaction.error);
  });
}

export async function getAll(storeName) {
  const db = await initDatabase();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(storeName, "readonly");
    const request = transaction.objectStore(storeName).getAll();
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

export async function put(storeName, value) {
  const db = await initDatabase();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(storeName, "readwrite");
    const request = transaction.objectStore(storeName).put(value);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

export async function remove(storeName, id) {
  const db = await initDatabase();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(storeName, "readwrite");
    const request = transaction.objectStore(storeName).delete(id);
    request.onsuccess = () => resolve();
    request.onerror = () => reject(request.error);
  });
}

function runDatabaseTransaction(storeNames, operation) {
  return initDatabase().then((db) => new Promise((resolve, reject) => {
    const transaction = db.transaction(storeNames, "readwrite");
    let result;
    let settled = false;

    const fail = (error) => {
      if (!settled) {
        settled = true;
        reject(error);
      }
      transaction.abort();
    };

    transaction.oncomplete = () => {
      if (!settled) {
        settled = true;
        resolve(result);
      }
    };
    transaction.onerror = () => {
      if (!settled) {
        settled = true;
        reject(transaction.error || new Error("Falha na operação IndexedDB."));
      }
    };
    transaction.onabort = () => {
      if (!settled) {
        settled = true;
        reject(transaction.error || new Error("Operação IndexedDB cancelada."));
      }
    };

    try {
      operation(transaction, (value) => {
        result = value;
      }, fail);
    } catch (error) {
      fail(error);
    }
  }));
}

function isRecord(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

export async function createActivity(activity) {
  if (!isRecord(activity)) {
    throw new TypeError("Actividade deve ser um objecto válido.");
  }
  const acceptedFields = new Set([
    "id", "title", "description", "category", "dueDate", "subjectId",
    "subjectName", "priority", "status", "durationMinutes",
    "createdAt", "updatedAt", "completedAt"
  ]);
  for (const field of Object.keys(activity)) {
    if (!acceptedFields.has(field)) {
      throw new TypeError(`${field} não é um campo permitido numa actividade.`);
    }
  }

  const timestamp = new Date().toISOString();
  const record = {
    id: activity.id === undefined ? crypto.randomUUID() : activity.id,
    title: activity.title,
    category: activity.category,
    dueDate: activity.dueDate === undefined ? null : activity.dueDate,
    subjectId: activity.subjectId === undefined ? null : activity.subjectId,
    subjectName: activity.subjectName === undefined ? null : activity.subjectName,
    priority: activity.priority,
    status: activity.status,
    createdAt: timestamp,
    updatedAt: timestamp,
    completedAt: activity.completedAt === undefined
      ? activity.status === "completed" ? timestamp : null
      : activity.completedAt
  };
  if (activity.description !== undefined) record.description = activity.description;
  if (activity.durationMinutes !== undefined) record.durationMinutes = activity.durationMinutes;

  return runDatabaseTransaction(["activities", "subjects"], (transaction, setResult, fail) => {
    const activitiesStore = transaction.objectStore("activities");
    const subjectsStore = transaction.objectStore("subjects");
    const existingRequest = activitiesStore.getAll();
    const subjectsRequest = subjectsStore.getAll();
    let existingActivities;
    let subjects;

    const saveWhenReady = () => {
      if (!existingActivities || !subjects) return;
      try {
        validateActivity(record, subjects, existingActivities);
        activitiesStore.add(record);
        setResult(record);
      } catch (error) {
        fail(error);
      }
    };

    existingRequest.onsuccess = () => {
      existingActivities = existingRequest.result;
      saveWhenReady();
    };
    subjectsRequest.onsuccess = () => {
      subjects = subjectsRequest.result;
      saveWhenReady();
    };
  });
}

export async function getActivities() {
  return getAll("activities");
}

export async function getActivityById(id) {
  validateRequiredId(id);
  return execute("activities", "readonly", (store) => store.get(id));
}

export async function getActivitiesByCategory(category) {
  return (await getActivities()).filter((activity) => activity.category === category);
}

export async function getActivitiesByStatus(status) {
  return (await getActivities()).filter((activity) => activity.status === status);
}

export async function getActivitiesBySubject(subjectId) {
  return (await getActivities()).filter((activity) =>
    activity.category === "academic" && activity.subjectId === subjectId
  );
}

const EDITABLE_ACTIVITY_FIELDS = [
  "title", "description", "category", "dueDate", "subjectId",
  "subjectName", "priority", "status", "durationMinutes"
];
const IMMUTABLE_ACTIVITY_FIELDS = ["id", "createdAt", "updatedAt", "completedAt"];

function nextActivityTimestamp(activity) {
  return new Date(Math.max(
    Date.now(),
    Date.parse(activity.createdAt),
    Date.parse(activity.updatedAt) + 1
  )).toISOString();
}

export async function updateActivity(id, changes) {
  validateRequiredId(id);
  if (!isRecord(changes)) {
    throw new TypeError("As alterações da actividade devem ser um objecto válido.");
  }
  for (const field of IMMUTABLE_ACTIVITY_FIELDS) {
    if (Object.prototype.hasOwnProperty.call(changes, field)) {
      throw new TypeError(`${field} é gerido pelo sistema e não pode ser alterado directamente.`);
    }
  }
  for (const field of Object.keys(changes)) {
    if (!EDITABLE_ACTIVITY_FIELDS.includes(field)) {
      throw new TypeError(`${field} não é um campo editável da actividade.`);
    }
  }

  return runDatabaseTransaction(["activities", "subjects"], (transaction, setResult, fail) => {
    const activitiesStore = transaction.objectStore("activities");
    const activityRequest = activitiesStore.get(id);
    const subjectsRequest = transaction.objectStore("subjects").getAll();
    let existing;
    let subjects;
    let activityLoaded = false;

    const updateWhenReady = () => {
      if (!activityLoaded || !subjects) return;
      try {
        if (!existing) {
          fail(new Error("Actividade não encontrada."));
          return;
        }

        const updated = { ...existing };
        for (const field of EDITABLE_ACTIVITY_FIELDS) {
          if (Object.prototype.hasOwnProperty.call(changes, field)) {
            updated[field] = changes[field];
          }
        }

        updated.updatedAt = nextActivityTimestamp(existing);
        if (updated.status === "completed") {
          updated.completedAt = existing.status === "completed"
            ? existing.completedAt
            : updated.updatedAt;
        } else {
          updated.completedAt = null;
        }

        validateActivity(updated, subjects);
        activitiesStore.put(updated);
        setResult(updated);
      } catch (error) {
        fail(error);
      }
    };

    activityRequest.onsuccess = () => {
      existing = activityRequest.result;
      activityLoaded = true;
      updateWhenReady();
    };
    subjectsRequest.onsuccess = () => {
      subjects = subjectsRequest.result;
      updateWhenReady();
    };
  });
}

export async function deleteActivity(id) {
  validateRequiredId(id);
  return runDatabaseTransaction(["activities"], (transaction, setResult, fail) => {
    const store = transaction.objectStore("activities");
    const request = store.get(id);
    request.onsuccess = () => {
      if (!request.result) {
        fail(new Error("Actividade não encontrada."));
        return;
      }
      store.delete(id);
      setResult({ deleted: true, id });
    };
  });
}

export async function createPhysicalSession(session) {
  if (!isRecord(session)) {
    throw new TypeError("Sessão física deve ser um objecto válido.");
  }
  const allowedFields = new Set(["id", "activity", "date", "durationMinutes", "observation"]);
  for (const field of Object.keys(session)) {
    if (!allowedFields.has(field)) {
      throw new TypeError(`${field} não é um campo permitido numa sessão física.`);
    }
  }

  const timestamp = new Date().toISOString();
  const record = {
    id: session.id === undefined ? crypto.randomUUID() : session.id,
    activity: session.activity,
    date: session.date,
    durationMinutes: session.durationMinutes,
    createdAt: timestamp,
    updatedAt: timestamp
  };
  if (session.observation !== undefined) record.observation = session.observation;
  validatePhysicalSession(record);

  return runDatabaseTransaction(["physicalSessions"], (transaction, setResult) => {
    const request = transaction.objectStore("physicalSessions").add(record);
    request.onsuccess = () => setResult(record);
  });
}

export async function getPhysicalSessions() {
  return getAll("physicalSessions");
}

export async function getPhysicalSessionById(id) {
  validateRequiredId(id);
  return execute("physicalSessions", "readonly", (store) => store.get(id));
}

export async function getPhysicalSessionsByDate(date) {
  validateCalendarDate(date, "date");
  return (await getPhysicalSessions()).filter((session) => session.date === date);
}

export async function getPhysicalSessionHistory() {
  return (await getPhysicalSessions()).sort((first, second) =>
    first.date.localeCompare(second.date) ||
    first.createdAt.localeCompare(second.createdAt) ||
    first.id.localeCompare(second.id)
  );
}

export async function getPhysicalSessionsByDateRange(startDate, endDate) {
  validateCalendarDate(startDate, "startDate");
  validateCalendarDate(endDate, "endDate");
  if (startDate > endDate) {
    throw new RangeError("startDate não pode ser posterior a endDate.");
  }
  return (await getPhysicalSessions())
    .filter((session) => session.date >= startDate && session.date <= endDate)
    .sort((first, second) =>
      first.date.localeCompare(second.date) ||
      first.createdAt.localeCompare(second.createdAt) ||
      first.id.localeCompare(second.id)
    );
}

const EDITABLE_PHYSICAL_SESSION_FIELDS = ["activity", "date", "durationMinutes", "observation"];

function nextSessionTimestamp(session) {
  return new Date(Math.max(
    Date.now(),
    Date.parse(session.createdAt),
    Date.parse(session.updatedAt) + 1
  )).toISOString();
}

export async function updatePhysicalSession(id, changes) {
  validateRequiredId(id);
  if (!isRecord(changes)) {
    throw new TypeError("As alterações da sessão física devem ser um objecto válido.");
  }
  for (const field of Object.keys(changes)) {
    if (!EDITABLE_PHYSICAL_SESSION_FIELDS.includes(field)) {
      throw new TypeError(`${field} não é um campo editável da sessão física.`);
    }
  }

  return runDatabaseTransaction(["physicalSessions"], (transaction, setResult, fail) => {
    const store = transaction.objectStore("physicalSessions");
    const request = store.get(id);
    request.onsuccess = () => {
      const existing = request.result;
      if (!existing) {
        fail(new Error("Sessão física não encontrada."));
        return;
      }

      const updated = { ...existing, ...changes };
      if (changes.observation === undefined) delete updated.observation;
      updated.id = existing.id;
      updated.createdAt = existing.createdAt;
      updated.updatedAt = nextSessionTimestamp(existing);

      try {
        validatePhysicalSession(updated);
        const updateRequest = store.put(updated);
        updateRequest.onsuccess = () => setResult(updated);
      } catch (error) {
        fail(error);
      }
    };
  });
}

export async function deletePhysicalSession(id) {
  validateRequiredId(id);
  return runDatabaseTransaction(["physicalSessions"], (transaction, setResult, fail) => {
    const store = transaction.objectStore("physicalSessions");
    const request = store.get(id);
    request.onsuccess = () => {
      if (!request.result) {
        fail(new Error("Sessão física não encontrada."));
        return;
      }
      store.delete(id);
      setResult({ deleted: true, id });
    };
  });
}

export async function getPhysicalDailyGoal() {
  const setting = await execute("settings", "readonly", (store) => store.get("physicalDailyGoal"));
  return setting ? setting.minutes : 60;
}

export async function setPhysicalDailyGoal(minutes) {
  validatePositiveInteger(minutes, "minutes");
  return execute("settings", "readwrite", (store) =>
    store.put({ id: "physicalDailyGoal", minutes })
  ).then(() => minutes);
}

export async function updateProfileAvatar(avatarDataUrl) {
  if (avatarDataUrl !== null && !isValidAvatarDataUrl(avatarDataUrl)) {
    throw new TypeError("A fotografia de perfil não é válida.");
  }
  const db = await initDatabase();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction("profile", "readwrite");
    const store = transaction.objectStore("profile");
    const request = store.get("main");
    let updatedProfile;

    request.onsuccess = () => {
      const profile = request.result;
      if (!profile) {
        transaction.abort();
        return;
      }
      updatedProfile = { ...profile };
      if (avatarDataUrl === null) delete updatedProfile.avatarDataUrl;
      else updatedProfile.avatarDataUrl = avatarDataUrl;
      store.put(updatedProfile);
    };
    request.onerror = () => transaction.abort();
    transaction.oncomplete = () => resolve(updatedProfile);
    transaction.onerror = () => reject(transaction.error || new Error("Não foi possível guardar a fotografia."));
    transaction.onabort = () => reject(transaction.error || new Error("Não foi possível guardar a fotografia."));
  });
}

export async function executeStores(storeNames, mode, operation) {
  const db = await initDatabase();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(storeNames, mode);
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error);
    transaction.onabort = () => reject(transaction.error || new Error("Operação IndexedDB cancelada."));
    try {
      operation(transaction);
    } catch (error) {
      transaction.abort();
      reject(error);
    }
  });
}

const DEFAULT_SUBJECTS = [
  "Segurança I", "Linguagem de Programação VII", "Engenharia de Software I",
  "Gestão de Conhecimento", "Administração de Bases de Dados I", "Multimédia",
  "Computação de Sistemas Distribuídos I", "Comércio Electrónico", "M.I.C I"
];

export async function initializeDefaults() {
  const [profiles, subjects] = await Promise.all([getAll("profile"), getAll("subjects")]);
  await executeStores(["profile", "subjects"], "readwrite", (transaction) => {
    if (!profiles.length) {
      transaction.objectStore("profile").put({
        id: "main",
        name: "Caçador",
        xp: 0,
        level: 1,
        rank: "E",
        activeDays: []
      });
    }
    if (!subjects.length) {
      for (const name of DEFAULT_SUBJECTS) {
        transaction.objectStore("subjects").put({
          id: crypto.randomUUID(),
          name,
          progress: 0
        });
      }
    }
  });
}

export async function setMissionDone(id, done) {
  const db = await initDatabase();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(["missions", "profile", "xpEvents"], "readwrite");
    const missionStore = transaction.objectStore("missions");
    const profileStore = transaction.objectStore("profile");
    const eventStore = transaction.objectStore("xpEvents");

    const missionRequest = missionStore.get(id);
    missionRequest.onerror = () => reject(missionRequest.error);
    missionRequest.onsuccess = () => {
      const mission = missionRequest.result;
      if (!mission) {
        transaction.abort();
        reject(new Error("Missão não encontrada."));
        return;
      }
      const desired = Boolean(done);
      if (mission.done === desired) {
        resolve({ changed: false, mission });
        return;
      }

      const profileRequest = profileStore.get("main");
      profileRequest.onerror = () => reject(profileRequest.error);
      profileRequest.onsuccess = () => {
        const profile = profileRequest.result;
        if (!profile) {
          transaction.abort();
          reject(new Error("Perfil principal não encontrado."));
          return;
        }

        mission.done = desired;
        const xp = Math.max(0, Number(mission.xp) || 0);
        if (desired) {
          profile.xp = (Number(profile.xp) || 0) + xp;
          eventStore.put({
            id: `mission:${mission.id}:complete`,
            xp,
            date: new Date().toISOString(),
            source: "mission"
          });
        } else {
          profile.xp = Math.max(0, (Number(profile.xp) || 0) - xp);
          eventStore.delete(`mission:${mission.id}:complete`);
          eventStore.put({
            id: `mission:${mission.id}:reverse`,
            xp: -xp,
            date: new Date().toISOString(),
            source: "mission-reversal"
          });
        }

        const level = Math.floor(profile.xp / 300) + 1;
        profile.level = level;
        profile.rank = level >= 20 ? "S" : level >= 12 ? "A" : level >= 8 ? "B" :
          level >= 5 ? "C" : level >= 3 ? "D" : "E";
        missionStore.put(mission);
        profileStore.put(profile);
        transaction.oncomplete = () => resolve({ changed: true, mission, profile });
      };
    };
    transaction.onerror = () => reject(transaction.error);
  });
}

export const BACKUP_APP_ID = "academy-system";
export const BACKUP_VERSION = 3;

const ORIGINAL_BACKUP_STORES = [
  "profile", "missions", "subjects", "calendar",
  "focusSessions", "achievements", "xpEvents", "settings"
];
const BACKUP_STORES_BY_VERSION = {
  1: ORIGINAL_BACKUP_STORES,
  2: [...ORIGINAL_BACKUP_STORES, "activities"],
  3: [...ORIGINAL_BACKUP_STORES, "activities", "physicalSessions"]
};
const ALL_BACKUP_STORES = BACKUP_STORES_BY_VERSION[3];

export async function createBackup() {
  const db = await initDatabase();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(ALL_BACKUP_STORES, "readonly");
    const data = {};

    transaction.oncomplete = () => resolve({
      appId: BACKUP_APP_ID,
      backupVersion: BACKUP_VERSION,
      createdAt: new Date().toISOString(),
      data
    });
    transaction.onerror = () => reject(transaction.error || new Error("Não foi possível exportar o backup."));
    transaction.onabort = () => reject(transaction.error || new Error("A exportação do backup foi cancelada."));

    for (const storeName of ALL_BACKUP_STORES) {
      const request = transaction.objectStore(storeName).getAll();
      request.onsuccess = () => {
        data[storeName] = request.result;
      };
    }
  });
}

function assertRecordArrays(backup, storeNames) {
  for (const storeName of storeNames) {
    if (!Object.prototype.hasOwnProperty.call(backup.data, storeName)) {
      throw new Error(`Campo obrigatório em falta: ${storeName}.`);
    }
    if (!Array.isArray(backup.data[storeName])) {
      throw new Error(`A secção ${storeName} deve ser uma lista.`);
    }

    const seenIds = new Set();
    for (const record of backup.data[storeName]) {
      if (!isRecord(record)) {
        throw new Error(`Existe um registo inválido em ${storeName}.`);
      }
      if (typeof record.id !== "string" || !record.id.trim()) {
        throw new Error(`Existe um registo sem ID válido em ${storeName}.`);
      }
      if (seenIds.has(record.id)) {
        throw new Error(`Existem IDs duplicados em ${storeName}: ${record.id}.`);
      }
      seenIds.add(record.id);
    }
  }
}

function assertAllowedFields(record, requiredFields, optionalFields, storeName) {
  for (const field of requiredFields) {
    if (!Object.prototype.hasOwnProperty.call(record, field)) {
      throw new Error(`Campo obrigatório em falta num registo de ${storeName}: ${field}.`);
    }
  }
  const allowedFields = new Set([...requiredFields, ...optionalFields]);
  for (const field of Object.keys(record)) {
    if (!allowedFields.has(field)) {
      throw new Error(`Campo não permitido num registo de ${storeName}: ${field}.`);
    }
  }
}

function validateActivityBackupRecords(activities, subjects) {
  const requiredFields = [
    "id", "title", "category", "dueDate", "subjectId", "subjectName",
    "priority", "status", "createdAt", "updatedAt", "completedAt"
  ];
  for (const activity of activities) {
    assertAllowedFields(
      activity,
      requiredFields,
      ["description", "durationMinutes"],
      "activities"
    );
  }
  validateActivityList(activities, subjects);
}

function validatePhysicalSessionBackupRecords(sessions) {
  const requiredFields = [
    "id", "activity", "date", "durationMinutes", "createdAt", "updatedAt"
  ];
  for (const session of sessions) {
    assertAllowedFields(session, requiredFields, ["observation"], "physicalSessions");
  }
  validatePhysicalSessionList(sessions);
}

export function validateBackup(backup) {
  if (!backup || typeof backup !== "object" || Array.isArray(backup)) {
    throw new Error("O ficheiro não contém uma estrutura de backup válida.");
  }
  if (backup.appId !== BACKUP_APP_ID) {
    throw new Error("O ficheiro não pertence ao Academy System.");
  }
  if (!Number.isInteger(backup.backupVersion) ||
      !Object.prototype.hasOwnProperty.call(BACKUP_STORES_BY_VERSION, backup.backupVersion)) {
    throw new Error(`Versão de backup incompatível: ${String(backup.backupVersion)}.`);
  }
  if (!isValidIsoTimestamp(backup.createdAt)) {
    throw new Error("A data de criação do backup é inválida.");
  }
  if (!backup.data || typeof backup.data !== "object" || Array.isArray(backup.data)) {
    throw new Error("O backup não contém a estrutura de dados.");
  }

  const stores = BACKUP_STORES_BY_VERSION[backup.backupVersion];
  const allowedStores = new Set(stores);
  for (const storeName of Object.keys(backup.data)) {
    if (!allowedStores.has(storeName)) {
      throw new Error(`Store não permitida num backup V${backup.backupVersion}: ${storeName}.`);
    }
  }
  assertRecordArrays(backup, stores);
  if (backup.backupVersion === 1 &&
      (Object.prototype.hasOwnProperty.call(backup.data, "activities") ||
       Object.prototype.hasOwnProperty.call(backup.data, "physicalSessions"))) {
    throw new Error("Um backup V1 não pode conter stores de versões posteriores.");
  }
  if (backup.backupVersion === 2 &&
      Object.prototype.hasOwnProperty.call(backup.data, "physicalSessions")) {
    throw new Error("Um backup V2 não pode conter physicalSessions.");
  }

  const profiles = backup.data.profile;
  if (profiles.length !== 1 || profiles[0].id !== "main") {
    throw new Error("O backup deve conter exactamente um perfil principal.");
  }
  if (typeof profiles[0].name !== "string" ||
      !Number.isFinite(profiles[0].xp) || profiles[0].xp < 0 ||
      !Array.isArray(profiles[0].activeDays) ||
      !Number.isInteger(profiles[0].level) || profiles[0].level < 1 ||
      typeof profiles[0].rank !== "string") {
    throw new Error("Os dados do perfil são inválidos.");
  }
  if (profiles[0].avatarDataUrl !== undefined &&
      profiles[0].avatarDataUrl !== null &&
      !isValidAvatarDataUrl(profiles[0].avatarDataUrl)) {
    throw new Error("A fotografia do perfil no backup é inválida.");
  }

  for (const mission of backup.data.missions) {
    if (typeof mission.title !== "string" || !mission.title.trim() ||
        typeof mission.subject !== "string" || !mission.subject.trim() ||
        !Number.isFinite(mission.xp) || mission.xp <= 0 ||
        typeof mission.done !== "boolean" ||
        (mission.dueDate !== undefined && mission.dueDate !== null &&
         typeof mission.dueDate !== "string")) {
      throw new Error("Existe uma missão com dados inválidos.");
    }
    if (mission.dueDate !== undefined && mission.dueDate !== null &&
        !isRealCalendarDate(mission.dueDate)) {
      throw new Error("Existe uma missão com data inválida.");
    }
    if (mission.createdAt !== undefined && !isValidIsoTimestamp(mission.createdAt)) {
      throw new Error("Existe uma missão com timestamp de criação inválido.");
    }
  }

  for (const subject of backup.data.subjects) {
    if (typeof subject.name !== "string" || !subject.name.trim() ||
        !Number.isFinite(subject.progress) || subject.progress < 0 || subject.progress > 100) {
      throw new Error("Existe uma disciplina com dados inválidos.");
    }
  }

  for (const event of backup.data.calendar) {
    if (typeof event.title !== "string" || !event.title.trim() || !isRealCalendarDate(event.date)) {
      throw new Error("Existe um evento de calendário inválido.");
    }
  }

  for (const session of backup.data.focusSessions) {
    if (!Number.isFinite(session.minutes) || session.minutes <= 0 ||
        !(isRealCalendarDate(session.date) || isValidIsoTimestamp(session.date))) {
      throw new Error("Existe uma sessão de foco inválida.");
    }
  }

  for (const event of backup.data.xpEvents) {
    if (!Number.isFinite(event.xp) ||
        !(isRealCalendarDate(event.date) || isValidIsoTimestamp(event.date)) ||
        typeof event.source !== "string" || !event.source.trim()) {
      throw new Error("Existe um evento de XP inválido.");
    }
  }

  if (backup.data.settings.some((setting) => setting.id === "physicalDailyGoal")) {
    const goal = backup.data.settings.find((setting) => setting.id === "physicalDailyGoal");
    if (!Number.isInteger(goal.minutes) || goal.minutes <= 0) {
      throw new Error("A meta física diária do backup é inválida.");
    }
  }

  if (backup.backupVersion >= 2) {
    validateActivityBackupRecords(backup.data.activities, backup.data.subjects);
  }
  if (backup.backupVersion >= 3) {
    validatePhysicalSessionBackupRecords(backup.data.physicalSessions);
  }

  return true;
}

export function parseBackup(json) {
  if (typeof json !== "string") {
    throw new TypeError("O backup deve ser fornecido como texto JSON.");
  }
  let backup;
  try {
    backup = JSON.parse(json);
  } catch {
    throw new Error("O ficheiro não contém JSON válido.");
  }
  validateBackup(backup);
  return backup;
}

export function getBackupRestorePlan(backup) {
  validateBackup(backup);
  const availableStores = new Set(BACKUP_STORES_BY_VERSION[backup.backupVersion]);
  const defaultGoalRequired = !backup.data.settings.some(
    (setting) => setting.id === "physicalDailyGoal"
  );
  const stores = ALL_BACKUP_STORES.map((name) => ({
    name,
    count: availableStores.has(name)
      ? backup.data[name].length + (name === "settings" && defaultGoalRequired ? 1 : 0)
      : 0,
    restored: availableStores.has(name)
  }));
  return {
    backupVersion: backup.backupVersion,
    createdAt: backup.createdAt,
    stores,
    emptyStores: stores.filter((store) => !store.restored).map((store) => store.name),
    defaultGoalRequired
  };
}

function getRestoreData(backup) {
  const data = Object.fromEntries(ALL_BACKUP_STORES.map((storeName) => [
    storeName,
    backup.data[storeName] || []
  ]));
  if (!data.settings.some((setting) => setting.id === "physicalDailyGoal")) {
    data.settings = [...data.settings, { id: "physicalDailyGoal", minutes: 60 }];
  }
  return data;
}

export async function restoreBackup(backup, { confirmed = false } = {}) {
  validateBackup(backup);
  if (!confirmed) return { restored: false, cancelled: true };

  const data = getRestoreData(backup);
  const db = await initDatabase();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(ALL_BACKUP_STORES, "readwrite");
    try {
      for (const storeName of ALL_BACKUP_STORES) {
        const store = transaction.objectStore(storeName);
        store.clear();
        for (const record of data[storeName]) store.put(record);
      }
    } catch (error) {
      reject(error);
      transaction.abort();
      return;
    }
    transaction.oncomplete = () => resolve({
      restored: true,
      backupVersion: backup.backupVersion,
      counts: Object.fromEntries(
        ALL_BACKUP_STORES.map((storeName) => [storeName, data[storeName].length])
      )
    });
    transaction.onerror = () => reject(transaction.error);
    transaction.onabort = () => reject(transaction.error || new Error("Restauro cancelado."));
  });
}

export async function deleteMission(id) {
  const db = await initDatabase();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(["missions", "profile", "xpEvents"], "readwrite");
    const missionStore = transaction.objectStore("missions");
    const profileStore = transaction.objectStore("profile");
    const eventStore = transaction.objectStore("xpEvents");

    const missionRequest = missionStore.get(id);
    missionRequest.onerror = () => reject(missionRequest.error);
    missionRequest.onsuccess = () => {
      const mission = missionRequest.result;
      if (!mission) {
        transaction.abort();
        reject(new Error("Missão não encontrada."));
        return;
      }

      missionStore.delete(id);
      eventStore.delete(`mission:${id}:complete`);
      eventStore.delete(`mission:${id}:reverse`);

      if (!mission.done) {
        transaction.oncomplete = () => resolve({ deleted: true, reversedXp: 0 });
        return;
      }

      const xp = Math.max(0, Number(mission.xp) || 0);
      const profileRequest = profileStore.get("main");
      profileRequest.onerror = () => reject(profileRequest.error);
      profileRequest.onsuccess = () => {
        const profile = profileRequest.result;
        if (!profile) {
          transaction.abort();
          reject(new Error("Perfil principal não encontrado."));
          return;
        }
        profile.xp = Math.max(0, (Number(profile.xp) || 0) - xp);
        const level = Math.floor(profile.xp / 300) + 1;
        profile.level = level;
        profile.rank = level >= 20 ? "S" : level >= 12 ? "A" : level >= 8 ? "B" :
          level >= 5 ? "C" : level >= 3 ? "D" : "E";
        profileStore.put(profile);
        eventStore.put({
          id: `mission:${id}:delete`,
          xp: -xp,
          date: new Date().toISOString(),
          source: "mission-deletion"
        });
        transaction.oncomplete = () => resolve({ deleted: true, reversedXp: xp });
      };
    };
    transaction.onerror = () => reject(transaction.error);
  });
}

export async function updateMission(id, changes) {
  const db = await initDatabase();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(["missions", "profile", "xpEvents"], "readwrite");
    const missionStore = transaction.objectStore("missions");
    const profileStore = transaction.objectStore("profile");
    const eventStore = transaction.objectStore("xpEvents");

    const missionRequest = missionStore.get(id);
    missionRequest.onerror = () => reject(missionRequest.error);
    missionRequest.onsuccess = () => {
      const mission = missionRequest.result;
      if (!mission) {
        transaction.abort();
        reject(new Error("Missão não encontrada."));
        return;
      }

      const previousXp = Math.max(0, Number(mission.xp) || 0);
      const nextXp = Math.max(0, Number(changes.xp) || 0);
      mission.title = changes.title;
      mission.subject = changes.subject;
      mission.xp = nextXp;
      mission.dueDate = changes.dueDate || null;

      if (!mission.done || previousXp === nextXp) {
        missionStore.put(mission);
        transaction.oncomplete = () => resolve({ changed: true, mission });
        return;
      }

      const profileRequest = profileStore.get("main");
      profileRequest.onerror = () => reject(profileRequest.error);
      profileRequest.onsuccess = () => {
        const profile = profileRequest.result;
        if (!profile) {
          transaction.abort();
          reject(new Error("Perfil principal não encontrado."));
          return;
        }
        const xpDifference = nextXp - previousXp;
        profile.xp = Math.max(0, (Number(profile.xp) || 0) + xpDifference);
        const level = Math.floor(profile.xp / 300) + 1;
        profile.level = level;
        profile.rank = level >= 20 ? "S" : level >= 12 ? "A" : level >= 8 ? "B" :
          level >= 5 ? "C" : level >= 3 ? "D" : "E";

        missionStore.put(mission);
        profileStore.put(profile);
        eventStore.put({
          id: `mission:${mission.id}:complete`,
          xp: nextXp,
          date: new Date().toISOString(),
          source: "mission"
        });
        transaction.oncomplete = () => resolve({ changed: true, mission, profile });
      };
    };
    transaction.onerror = () => reject(transaction.error);
  });
}

export async function migrateLegacyData() {
  const migrationSettings = await getAll("settings");
  if (migrationSettings.some((setting) => setting.id === "migration")) return;
  const existingProfiles = await getAll("profile");
  const existingMissions = await getAll("missions");
  const existingSubjects = await getAll("subjects");

  let legacy = null;
  const current = localStorage.getItem("academy_v2");
  const old = localStorage.getItem("academy_v1");
  try {
    if (current) {
      const envelope = JSON.parse(current);
      legacy = envelope?.data || null;
    }
    if (!legacy && old) legacy = JSON.parse(old);
  } catch {
    legacy = null;
  }

  if (!legacy) {
    return;
  }

  await executeStores(["profile", "missions", "subjects", "settings"], "readwrite", (transaction) => {
    const profileStore = transaction.objectStore("profile");
    const missionStore = transaction.objectStore("missions");
    const subjectStore = transaction.objectStore("subjects");
    const settingStore = transaction.objectStore("settings");

    if (!existingProfiles.length) {
      const legacyXp = Number.isFinite(legacy?.xp) ? Math.max(0, legacy.xp) : 0;
      const level = Math.floor(legacyXp / 300) + 1;
      profileStore.put({
        id: "main",
        name: "Caçador",
        xp: legacyXp,
        level,
        rank: level >= 20 ? "S" : level >= 12 ? "A" : level >= 8 ? "B" :
          level >= 5 ? "C" : level >= 3 ? "D" : "E",
        activeDays: Array.isArray(legacy?.days) ? legacy.days : []
      });
    }

    if (!existingSubjects.length) {
      for (const name of DEFAULT_SUBJECTS) {
        subjectStore.put({ id: crypto.randomUUID(), name, progress: 0 });
      }
    }

    let importedMissionCount = 0;
    if (Array.isArray(legacy?.quests)) {
      const importedFingerprints = [];
      for (const quest of legacy.quests) {
        if (!quest || typeof quest.title !== "string") continue;
        const id = quest.id !== undefined && quest.id !== null
          ? `legacy-${String(quest.id)}`
          : `legacy-${crypto.randomUUID()}`;
        const fingerprint = `${quest.title.trim()}|${quest.subject || "Sem disciplina"}|${Number(quest.xp) || 25}|${Boolean(quest.done)}`;
        const duplicate = existingMissions.some((mission) =>
          mission.id === id ||
          `${mission.title}|${mission.subject}|${mission.xp}|${Boolean(mission.done)}` === fingerprint
        ) || importedFingerprints.includes(fingerprint);
        if (duplicate) continue;
        missionStore.put({
          id,
          title: quest.title,
          subject: quest.subject || "Sem disciplina",
          xp: Number(quest.xp) || 25,
          done: Boolean(quest.done),
          dueDate: null,
          createdAt: new Date().toISOString()
        });
        importedFingerprints.push(fingerprint);
        importedMissionCount++;
      }
    }

    settingStore.put({
      id: "migration",
      source: current ? "localStorage-v2" : "localStorage-v1",
      importedMissionCount
    });
  });
}
