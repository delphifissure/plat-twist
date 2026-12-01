// Decision: is it worth an alert?
// The fit score must be above a threshold, and the event must be one of:
// sales open, builder named, price drop, or a new place with a high view score.
export const EVENT_TYPES = ['sales open', 'builder named', 'price drop', 'new place'];
export function worthAlert(event, { fit, viewScore }, { minFit = 60, highViewScore = 70 } = {}) {
  if (!EVENT_TYPES.includes(event.type)) return { alert: false, reason: 'Not an alert event.' };
  if (fit == null || fit < minFit) return { alert: false, reason: `Fit score ${fit ?? 'not known'} is below ${minFit}.` };
  if (event.type === 'new place' && !(viewScore >= highViewScore)) return { alert: false, reason: `New place, but view score ${viewScore ?? 'not measured'} is below ${highViewScore}.` };
  return { alert: true, reason: `Fit score ${fit}. ${event.type[0].toUpperCase() + event.type.slice(1)}.` };
}
