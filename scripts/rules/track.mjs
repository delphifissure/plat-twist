// Decision: should it be tracked?
// It must create at least one single-family lot in Frederick County, and must not be age-restricted or townhome-only.
export function shouldTrack(f) {
  if (!/^frederick( county)?$/i.test(String(f.county ?? '').trim())) return { track: false, reason: f.county ? `It is in ${f.county}, not Frederick County.` : 'The county is not stated.' };
  if (f.ageRestricted === true) return { track: false, reason: 'It is age-restricted.' };
  if (f.townhomeOnly === true) return { track: false, reason: 'It is townhomes only.' };
  if (f.singleFamilyLots == null) return { track: false, reason: 'The number of single-family lots is not stated.' };
  if (!(Number(f.singleFamilyLots) >= 1)) return { track: false, reason: 'It creates no single-family lots.' };
  return { track: true, reason: `${f.singleFamilyLots} single-family lot${Number(f.singleFamilyLots) === 1 ? '' : 's'} in Frederick County.` };
}
