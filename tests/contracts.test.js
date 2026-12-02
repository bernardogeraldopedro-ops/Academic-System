import test from "node:test";
import assert from "node:assert/strict";
import {
  ContractValidationError,
  validateActivity,
  validateActivityList,
  validatePhysicalSession,
  validatePhysicalSessionList,
  validateUniqueIds
} from "../src/domain/contracts.js";

const subjects = [
  { id: "seguranca", name: "Segurança I" },
  { id: "multimedia", name: "Multimédia" }
];

function activity(overrides = {}) {
  return {
    id: "activity-1",
    title: "Estudar conceitos",
    description: "Rever apontamentos",
    category: "academic",
    dueDate: "2026-12-10",
    subjectId: "seguranca",
    subjectName: "Segurança I",
    priority: "high",
    status: "planned",
    durationMinutes: 60,
    createdAt: "2026-11-30T10:00:00.000Z",
    updatedAt: "2026-11-30T10:00:00.000Z",
    completedAt: null,
    ...overrides
  };
}

function session(overrides = {}) {
  return {
    id: "session-1",
    activity: "Caminhada",
    date: "2026-11-30",
    durationMinutes: 30,
    observation: "Ritmo moderado",
    createdAt: "2026-11-30T10:00:00.000Z",
    updatedAt: "2026-11-30T10:00:00.000Z",
    ...overrides
  };
}

test("actividade válida", () => assert.equal(validateActivity(activity(), subjects), true));

test("título vazio", () => assert.throws(
  () => validateActivity(activity({ title: "   " }), subjects),
  ContractValidationError
));

test("título acima do limite", () => assert.throws(
  () => validateActivity(activity({ title: "A".repeat(101) }), subjects),
  ContractValidationError
));

test("descrição acima do limite", () => assert.throws(
  () => validateActivity(activity({ description: "D".repeat(501) }), subjects),
  ContractValidationError
));

test("categoria inválida", () => assert.throws(
  () => validateActivity(activity({ category: "work" }), subjects),
  ContractValidationError
));

test("estado inválido", () => assert.throws(
  () => validateActivity(activity({ status: "done" }), subjects),
  ContractValidationError
));

test("prioridade inválida", () => assert.throws(
  () => validateActivity(activity({ priority: "urgent" }), subjects),
  ContractValidationError
));

test("data impossível", () => assert.throws(
  () => validateActivity(activity({ dueDate: "2026-02-31" }), subjects),
  ContractValidationError
));

test("duração zero ou negativa", () => {
  assert.throws(() => validateActivity(activity({ durationMinutes: 0 }), subjects), ContractValidationError);
  assert.throws(() => validateActivity(activity({ durationMinutes: -5 }), subjects), ContractValidationError);
});

test("ID duplicado", () => assert.throws(
  () => validateUniqueIds([{ id: "a" }, { id: "a" }]),
  ContractValidationError
));

test("disciplina inexistente", () => assert.throws(
  () => validateActivity(activity({ subjectId: "inexistente", subjectName: "Inexistente" }), subjects),
  ContractValidationError
));

test("subjectName diferente do nome real", () => assert.throws(
  () => validateActivity(activity({ subjectName: "Outra disciplina" }), subjects),
  ContractValidationError
));

test("subjectId isolado", () => assert.throws(
  () => validateActivity(activity({ subjectName: null }), subjects),
  ContractValidationError
));

test("subjectName isolado", () => assert.throws(
  () => validateActivity(activity({ subjectId: null }), subjects),
  ContractValidationError
));

test("actividade física com disciplina", () => assert.throws(
  () => validateActivity(activity({
    category: "physical",
    subjectId: "seguranca",
    subjectName: "Segurança I"
  }), subjects),
  ContractValidationError
));

test("completedAt inconsistente", () => assert.throws(
  () => validateActivity(activity({ status: "completed", completedAt: null }), subjects),
  ContractValidationError
));

test("completedAt não concluído deve ser null", () => assert.throws(
  () => validateActivity(activity({
    status: "planned",
    completedAt: "2026-11-30T11:00:00.000Z"
  }), subjects),
  ContractValidationError
));

test("sessão física válida", () => assert.equal(validatePhysicalSession(session()), true));

test("sessão física sem duração", () => assert.throws(
  () => validatePhysicalSession(session({ durationMinutes: undefined }), []),
  ContractValidationError
));

test("timestamp ISO inválido", () => assert.throws(
  () => validateActivity(activity({
    createdAt: "2026-11-30T25:00:00.000Z",
    updatedAt: "2026-11-30T25:00:00.000Z"
  }), subjects),
  ContractValidationError
));

test("listas duplicadas de actividades e sessões", () => {
  assert.throws(
    () => validateActivityList([activity(), activity()], subjects),
    ContractValidationError
  );
  assert.throws(
    () => validatePhysicalSessionList([session(), session()], subjects),
    ContractValidationError
  );
});
