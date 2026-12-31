import type { AnalyticsDay } from "./businessAnalytics";

// The first local day can be partial. Never fill it or later quiet days with GA4.
export function audienceDays(local: { day: string; sessions: number; visitors: number }[], google: AnalyticsDay[] = []) {
  const first = local[0]?.day;
  const history = first ? google.filter(row => row.date < first) : google;
  return [...history, ...local.map(row => ({ date: row.day, sessions: row.sessions, users: row.visitors }))];
}
