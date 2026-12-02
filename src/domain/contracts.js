export const ACTIVITY_CATEGORIES = Object.freeze(["academic", "physical", "personal", "recovery"]);
export const ACTIVITY_PRIORITIES = Object.freeze(["low", "medium", "high"]);
export const ACTIVITY_STATUSES = Object.freeze(["planned", "in_progress", "completed", "cancelled"]);

export class ContractValidationError extends Error {
  constructor(errors) {
    super(errors.join(" "));
    this.name = "ContractValidationError";
    this.errors = errors;
  }
}

function fail(errors) {
  if (errors.length) throw new ContractValidationError(errors);
  return true;
}

export function validateRequiredId(id, fieldName = "id") {
  if (typeof id !== "string" || !id.trim()) {
    throw new ContractValidationError([`${fieldName} é obrigatório e deve ser uma string não vazia.`]);
  }
  return true;
}

export function validateUniqueIds(records, idField = "id") {
  const seen = new Set();
  const duplicates = [];
  for (const record of records || []) {
    if (!record || typeof record !== "object") continue;
    const id = record[idField];
    if (typeof id !== "string" || !id.trim()) continue;
    if (seen.has(id)) duplicates.push(id);
    seen.add(id);
  }
  if (duplicates.length) {
    throw new ContractValidationError([
      `Existem IDs duplicados: ${[...new Set(duplicates)].join(", ")}.`
    ]);
  }
  return true;
}

export function validateTitle(title, fieldName = "title", maxLength = 100) {
  if (typeof title !== "string") {
    throw new ContractValidationError([`${fieldName} deve ser uma string.`]);
  }
  const value = title.trim();
  if (value.length < 1) {
    throw new ContractValidationError([`${fieldName} é obrigatório.`]);
  }
  if (value.length > maxLength) {
    throw new ContractValidationError([`${fieldName} deve ter no máximo ${maxLength} caracteres.`]);
  }
  return true;
}

export function validateDescription(description, fieldName = "description", maxLength = 500) {
  if (description === undefined || description === null) return true;
  if (typeof description !== "string") {
    throw new ContractValidationError([`${fieldName} deve ser uma string ou null.`]);
  }
  if (description.trim().length > maxLength) {
    throw new ContractValidationError([`${fieldName} deve ter no máximo ${maxLength} caracteres.`]);
  }
  return true;
}

export function isRealCalendarDate(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split("-").map(Number);
  if (year < 1 || month < 1 || month > 12 || day < 1) return false;
  const leapYear = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
  const monthLengths = [31, leapYear ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  return day <= monthLengths[month - 1];
}

export function validateCalendarDate(value, fieldName = "dueDate") {
  if (value === null || value === undefined) return true;
  if (!isRealCalendarDate(value)) {
    throw new ContractValidationError([`${fieldName} deve ser uma data real no formato YYYY-MM-DD.`]);
  }
  return true;
}

export function isValidIsoTimestamp(value) {
  if (typeof value !== "string") return false;
  const match = /^(\d{4}-\d{2}-\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.(\d{1,3}))?(Z|[+-]\d{2}:\d{2})$/.exec(value);
  if (!match) return false;
  if (!isRealCalendarDate(match[1])) return false;
  const hour = Number(match[2]);
  const minute = Number(match[3]);
  const second = Number(match[4]);
  if (hour > 23 || minute > 59 || second > 59) return false;
  if (!Number.isFinite(Date.parse(value))) return false;
  if (match[6] !== "Z") {
    const offsetMatch = /^([+-])(\d{2}):(\d{2})$/.exec(match[6]);
    if (!offsetMatch) return false;
    const offsetHour = Number(offsetMatch[2]);
    const offsetMinute = Number(offsetMatch[3]);
    if (offsetMinute > 59) return false;
    if (offsetHour > 14 || (offsetHour === 14 && offsetMinute !== 0)) return false;
  }
  return true;
}

export function validateIsoTimestamp(value, fieldName = "timestamp") {
  if (!isValidIsoTimestamp(value)) {
    throw new ContractValidationError([`${fieldName} deve ser um timestamp ISO válido.`]);
  }
  return true;
}

export function validatePositiveInteger(value, fieldName = "durationMinutes") {
  if (!Number.isInteger(value) || value <= 0) {
    throw new ContractValidationError([`${fieldName} deve ser um número inteiro positivo.`]);
  }
  return true;
}

export function validateOptionalPositiveInteger(value, fieldName = "durationMinutes") {
  if (value === undefined || value === null) return true;
  return validatePositiveInteger(value, fieldName);
}

function timestampMilliseconds(value) {
  return isValidIsoTimestamp(value) ? Date.parse(value) : null;
}

export function validateActivity(activity, subjects = [], existingActivities = []) {
  if (!activity || typeof activity !== "object" || Array.isArray(activity)) {
    throw new ContractValidationError(["Activity deve ser um objeto válido."]);
  }

  const errors = [];
  const add = (condition, message) => {
    if (!condition) errors.push(message);
  };

  add(typeof activity.id === "string" && Boolean(activity.id.trim()), "id é obrigatório e deve ser uma string não vazia.");
  add(typeof activity.title === "string" && activity.title.trim().length >= 1 && activity.title.trim().length <= 100,
    "title é obrigatório e deve ter entre 1 e 100 caracteres.");
  if (activity.description !== undefined && activity.description !== null) {
    add(typeof activity.description === "string", "description deve ser uma string ou null.");
    if (typeof activity.description === "string") {
      add(activity.description.trim().length <= 500, "description deve ter no máximo 500 caracteres.");
    }
  }
  add(ACTIVITY_CATEGORIES.includes(activity.category), "category deve ser academic, physical, personal ou recovery.");
  add(ACTIVITY_PRIORITIES.includes(activity.priority), "priority deve ser low, medium ou high.");
  add(ACTIVITY_STATUSES.includes(activity.status), "status deve ser planned, in_progress, completed ou cancelled.");

  if (activity.dueDate !== undefined && activity.dueDate !== null) {
    add(isRealCalendarDate(activity.dueDate), "dueDate deve ser uma data real no formato YYYY-MM-DD.");
  }
  if (activity.durationMinutes !== undefined && activity.durationMinutes !== null) {
    add(Number.isInteger(activity.durationMinutes) && activity.durationMinutes > 0,
      "durationMinutes deve ser um número inteiro positivo.");
  }

  add(isValidIsoTimestamp(activity.createdAt), "createdAt deve ser um timestamp ISO válido.");
  add(isValidIsoTimestamp(activity.updatedAt), "updatedAt deve ser um timestamp ISO válido.");

  const created = timestampMilliseconds(activity.createdAt);
  const updated = timestampMilliseconds(activity.updatedAt);
  if (created !== null && updated !== null) {
    add(updated >= created, "updatedAt não pode ser anterior a createdAt.");
  }

  if (activity.status === "completed") {
    add(isValidIsoTimestamp(activity.completedAt),
      "completedAt deve ser um timestamp ISO válido quando status é completed.");
    const completed = timestampMilliseconds(activity.completedAt);
    if (created !== null && completed !== null) {
      add(completed >= created, "completedAt não pode ser anterior a createdAt.");
    }
  } else {
    add(activity.completedAt === null,
      "completedAt deve ser null quando status não é completed.");
  }

  const subjectId = activity.subjectId === undefined ? null : activity.subjectId;
  const subjectName = activity.subjectName === undefined ? null : activity.subjectName;

  if (activity.category === "academic") {
    if (subjectId === null && subjectName === null) {
      // Academic activity may exist without an associated discipline.
    } else if (subjectId === null || subjectName === null) {
      errors.push("Uma actividade académica não pode ter subjectId ou subjectName isolado.");
    } else {
      if (typeof subjectId !== "string" || typeof subjectName !== "string") {
        errors.push("subjectId e subjectName devem ser strings ou null.");
      } else {
        const subject = subjects.find((item) => item.id === subjectId);
        if (!subject) {
          errors.push("A disciplina associada a subjectId não existe.");
        } else if (subject.name !== subjectName) {
          errors.push("subjectName não corresponde ao nome real da disciplina.");
        }
      }
    }
  } else if (activity.category) {
    add(subjectId === null && subjectName === null,
      "Actividades físicas, pessoais e de recuperação não podem ter disciplina associada.");
  }

  if (Array.isArray(existingActivities)) {
    const duplicates = existingActivities.filter((item) =>
      item && item.id === activity.id && item !== activity
    ).length > 0;
    add(!duplicates, "Já existe uma actividade com este id.");
  }

  return fail(errors);
}

export function validateActivityList(activities, subjects = []) {
  if (!Array.isArray(activities)) {
    throw new ContractValidationError(["activities deve ser uma lista."]);
  }
  validateUniqueIds(activities);
  const errors = [];
  for (const activity of activities) {
    try {
      validateActivity(activity, subjects);
    } catch (error) {
      errors.push(...(error.errors || [error.message]));
    }
  }
  return fail(errors);
}

export function validatePhysicalSession(session, existingSessions = []) {
  if (!session || typeof session !== "object" || Array.isArray(session)) {
    throw new ContractValidationError(["PhysicalSession deve ser um objeto válido."]);
  }
  const errors = [];
  const add = (condition, message) => {
    if (!condition) errors.push(message);
  };

  add(typeof session.id === "string" && Boolean(session.id.trim()),
    "id é obrigatório e deve ser uma string não vazia.");
  add(typeof session.activity === "string" && Boolean(session.activity.trim()),
    "activity é obrigatório e deve ser uma string não vazia.");
  add(isRealCalendarDate(session.date), "date deve ser uma data real no formato YYYY-MM-DD.");
  add(Number.isInteger(session.durationMinutes) && session.durationMinutes > 0,
    "durationMinutes deve ser um número inteiro positivo.");
  if (session.observation !== undefined && session.observation !== null) {
    add(typeof session.observation === "string", "observation deve ser uma string ou null.");
  }
  add(isValidIsoTimestamp(session.createdAt), "createdAt deve ser um timestamp ISO válido.");
  add(isValidIsoTimestamp(session.updatedAt), "updatedAt deve ser um timestamp ISO válido.");

  const created = timestampMilliseconds(session.createdAt);
  const updated = timestampMilliseconds(session.updatedAt);
  if (created !== null && updated !== null) {
    add(updated >= created, "updatedAt não pode ser anterior a createdAt.");
  }

  if (Array.isArray(existingSessions)) {
    const duplicates = existingSessions.filter((item) =>
      item && item.id === session.id && item !== session
    ).length > 0;
    add(!duplicates, "Já existe uma sessão física com este id.");
  }

  return fail(errors);
}

export function validatePhysicalSessionList(sessions) {
  if (!Array.isArray(sessions)) {
    throw new ContractValidationError(["physicalSessions deve ser uma lista."]);
  }
  validateUniqueIds(sessions);
  const errors = [];
  for (const session of sessions) {
    try {
      validatePhysicalSession(session);
    } catch (error) {
      errors.push(...(error.errors || [error.message]));
    }
  }
  return fail(errors);
}
