// Decision: how often to check it?
// Close to selling: every day. Approved: every week. Early proposals: every month. Finished or stalled: every quarter.
import { addDays } from './text.mjs';

export const DEFAULT_DAYS = {
  'Listed': 1, 'Pending': 1, 'Coming soon': 1, 'Plat filed': 1, 'Site work started': 1,
  'Selling': 7, 'Lot listed': 7, 'Preliminary plan approved': 7, 'Approved, stage unknown': 7,
  'Proposed': 30, 'Rezoned or annexed': 30, 'Preliminary plan filed': 30,
  'Sold out': 90, 'Stalled': 90, 'Off the market': 90, 'Sold': 90, 'Builder only': 90,
};
export const checkEveryDays = (stage, table = DEFAULT_DAYS) => table[stage] ?? DEFAULT_DAYS[stage] ?? 30;
export const nextCheck = (stage, lastChecked, table) => addDays(lastChecked, checkEveryDays(stage, table));
export const isDue = (nextCheckDate, today) => !nextCheckDate || nextCheckDate <= today;
