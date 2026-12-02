import { isRealCalendarDate } from "./contracts.js";

function localDateString(date) {
  const year = String(date.getFullYear()).padStart(4, "0");
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function isActivityOverdue(activity, today = localDateString(new Date())) {
  return Boolean(
    activity &&
    isRealCalendarDate(activity.dueDate) &&
    isRealCalendarDate(today) &&
    activity.dueDate < today &&
    activity.status !== "completed" &&
    activity.status !== "cancelled"
  );
}
