import { isRealCalendarDate, validatePositiveInteger } from "./contracts.js";

export function calculateDailyPhysicalMinutes(sessions, date) {
  if (!Array.isArray(sessions)) {
    throw new TypeError("sessions deve ser uma lista.");
  }
  if (!isRealCalendarDate(date)) {
    throw new TypeError("date deve ser uma data real no formato YYYY-MM-DD.");
  }

  return sessions.reduce((total, session) => {
    if (session?.date !== date) return total;
    validatePositiveInteger(session.durationMinutes, "durationMinutes");
    return total + session.durationMinutes;
  }, 0);
}

export function calculateDailyPhysicalProgress(sessions, date, goalMinutes = 60) {
  validatePositiveInteger(goalMinutes, "goalMinutes");
  const totalMinutes = calculateDailyPhysicalMinutes(sessions, date);
  return {
    date,
    totalMinutes,
    goalMinutes,
    progressPercent: Math.min(Math.round((totalMinutes / goalMinutes) * 10000) / 100, 100),
    goalReached: totalMinutes >= goalMinutes
  };
}
