import test from "node:test";
import assert from "node:assert/strict";
import { getAreaSummary } from "../src/ui/modules/dashboard.js";
import { getCalendarPlanningItems } from "../src/ui/modules/calendar.js";
import { getEvolutionAreaSummary } from "../src/ui/modules/evolution.js";

const activity = (id, category, status = "planned", dueDate = null) => ({
  id,
  category,
  status,
  dueDate
});

test("Dashboard mantém indicadores separados para as quatro áreas", () => {
  const activities = [
    activity("academic-late", "academic", "planned", "2026-11-30"),
    activity("academic-done", "academic", "completed"),
    activity("personal-open", "personal", "in_progress"),
    activity("personal-done", "personal", "completed"),
    activity("recovery-one", "recovery"),
    activity("planned-physical", "physical")
  ];
  const physicalSessions = [
    { date: "2026-12-01", durationMinutes: 20 },
    { date: "2026-12-01", durationMinutes: 25 },
    { date: "2026-11-30", durationMinutes: 90 }
  ];

  assert.deepEqual(getAreaSummary(activities, physicalSessions, 60, "2026-12-01"), {
    academic: { pending: 1, completed: 1, overdue: 1 },
    physical: {
      date: "2026-12-01",
      totalMinutes: 45,
      goalMinutes: 60,
      progressPercent: 75,
      goalReached: false
    },
    personal: { pending: 1, completed: 1 },
    recovery: { count: 1 }
  });
});

test("Calendário lista actividades por categoria e mantém sessões realizadas separadas", () => {
  const items = getCalendarPlanningItems(
    [{ id: "event", title: "Evento antigo", date: "2026-11-01" }],
    [{ id: "mission", title: "Missão", dueDate: "2026-12-03" }],
    [
      { id: "academic", title: "Estudo", category: "academic", dueDate: "2026-12-04", subjectId: "s1" },
      { id: "physical", title: "Caminhada planeada", category: "physical", dueDate: "2026-12-05" },
      { id: "personal", title: "Leitura", category: "personal", dueDate: "2026-12-06" },
      { id: "recovery", title: "Pausa", category: "recovery", dueDate: "2026-12-07" },
      { id: "cancelled", title: "Cancelada", category: "academic", dueDate: "2026-12-08", status: "cancelled" }
    ],
    [{ id: "s1", name: "Matemática" }]
  );

  assert.deepEqual(items.map((item) => item.type), [
    "event", "mission", "academic", "physical", "personal", "recovery"
  ]);
  assert.equal(items[2].subjectName, "Matemática");
  assert.equal(items.some((item) => item.title.includes("Cancelada")), false);
  assert.equal(items.some((item) => item.type === "physical-session"), false);
});

test("Evolução separa indicadores académicos e minutos físicos dos últimos sete dias", () => {
  const summary = getEvolutionAreaSummary([
    activity("complete", "academic", "completed"),
    activity("pending", "academic", "in_progress"),
    activity("late", "academic", "planned", "2026-11-30"),
    activity("personal", "personal", "completed")
  ], [
    { date: "2026-11-25", durationMinutes: 10 },
    { date: "2026-12-01", durationMinutes: 20 },
    { date: "2026-12-02", durationMinutes: 100 }
  ], "2026-12-01");

  assert.deepEqual(summary, {
    academic: { completed: 1, pending: 2, overdue: 1 },
    physicalDates: [
      "2026-11-25", "2026-11-26", "2026-11-27", "2026-11-28",
      "2026-11-29", "2026-11-30", "2026-12-01"
    ],
    physicalMinutes: [10, 0, 0, 0, 0, 0, 20],
    physicalWeekTotal: 30
  });
});
