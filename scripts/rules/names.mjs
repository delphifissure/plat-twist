// The repository is public. Owner names are kept only when they are clearly a company.
const COMPANY = /\b(LLC|L\.L\.C\.?|INC\.?|INCORPORATED|CORP\.?|CORPORATION|COMPANY|CO\.|LP|L\.P\.|LLP|LLLP|LTD\.?|LIMITED|PARTNERS(HIP)?|HOMES?|BUILDERS?|DEVELOPMENT|DEVELOPERS?|PROPERTIES|HOLDINGS|VENTURES?|INVESTMENTS?|REALTY|CONSTRUCTION|ASSOCIATES|ENTERPRISES|GROUP|COMMUNITIES|CAPITAL|LAND CO|BANK|CHURCH|COUNTY|CITY OF|TOWN OF|STATE OF|BOARD OF|UNIVERSITY|COLLEGE|ASSOCIATION|FOUNDATION)\b/i;
const PERSONAL = /\b(TRUST(EE)?S?|ESTATE OF|ET ?AL|ET ?UX|ET ?VIR|JR\.?|SR\.?|LIVING|REVOCABLE|FAMILY)\b/i;
export function isCompanyName(name) {
  const s = String(name ?? '').trim();
  return s.length > 2 && COMPANY.test(s) && !PERSONAL.test(s);
}
export const companyOnly = name => (isCompanyName(name) ? String(name).trim() : '');
