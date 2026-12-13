const IST_OFFSET_MS = 330 * 60 * 1000; // Asia/Kolkata is fixed UTC+05:30

/**
 * Returns the YYYY-MM-DD date string in Asia/Kolkata for a given Date.
 */
export function getIstDateKey(date: Date = new Date()): string {
  const shifted = new Date(date.getTime() + IST_OFFSET_MS);
  const year = shifted.getUTCFullYear();
  const month = String(shifted.getUTCMonth() + 1).padStart(2, "0");
  const day = String(shifted.getUTCDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

/**
 * Returns a Date representing 00:00:00.000 IST on the date `daysAgo` days before `now`.
 */
export function getIstDayStartUtc(daysAgo = 0, now: Date = new Date()): Date {
  const shifted = new Date(now.getTime() + IST_OFFSET_MS);
  const utcMidnightOfIst = Date.UTC(
    shifted.getUTCFullYear(),
    shifted.getUTCMonth(),
    shifted.getUTCDate() - daysAgo,
    0,
    0,
    0,
    0
  );
  return new Date(utcMidnightOfIst - IST_OFFSET_MS);
}

/**
 * Returns an array of the last N days (oldest first) in Asia/Kolkata with label + YYYY-MM-DD key.
 */
export function getLastNIstDays(
  days = 7,
  now: Date = new Date()
): Array<{ dateKey: string; label: string }> {
  const result: Array<{ dateKey: string; label: string }> = [];
  for (let i = days - 1; i >= 0; i--) {
    const startUtc = getIstDayStartUtc(i, now);
    const shifted = new Date(startUtc.getTime() + IST_OFFSET_MS);
    const dateKey = getIstDateKey(startUtc);
    const label = new Intl.DateTimeFormat("en-IN", {
      month: "short",
      day: "numeric",
      timeZone: "UTC",
    }).format(shifted);
    result.push({ dateKey, label });
  }
  return result;
}

export function formatIstDateTime(date: Date | string): string {
  const d = typeof date === "string" ? new Date(date) : date;
  return new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  }).format(d);
}
