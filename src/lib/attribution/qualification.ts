export const FIRM_TYPES = [
  { value: "fund", label: "Investment firm or fund" },
  { value: "brokerage", label: "Commercial brokerage" },
  { value: "owner-operator", label: "Property owner or operator" },
  { value: "family-office", label: "Family office" },
  { value: "client-services", label: "Firm handling work for clients" },
  { value: "other", label: "Other business" },
] as const;
export type FirmType = (typeof FIRM_TYPES)[number]["value"];

export const AUM_BANDS = [
  { value: "under-500m", label: "Under $500M" },
  { value: "500m-1b", label: "$500M to $1B" },
  { value: "1b-5b", label: "$1B to $5B" },
  { value: "5b-plus", label: "$5B or more" },
] as const;
export type AumBand = (typeof AUM_BANDS)[number]["value"];

/** Asked only for firm types whose fit depends on headcount. */
export const COMPANY_SIZES = [
  { value: "1-9", label: "1 to 9 employees", minEmployees: 1 },
  { value: "10-49", label: "10 to 49 employees", minEmployees: 10 },
  { value: "50-249", label: "50 to 249 employees", minEmployees: 50 },
  { value: "250-plus", label: "250 or more employees", minEmployees: 250 },
] as const;
export function asksCompanySize(firmType: string): boolean {
  return firmType === "other" || firmType === "client-services";
}
export type CompanySize = (typeof COMPANY_SIZES)[number]["value"];

/** Client firms and other businesses qualify at this headcount or more. Change here only. */
export const MIN_QUALIFIED_EMPLOYEES = 10;

/**
 * Fit rule: fund with at least $500M AUM, commercial brokerage, property operator or family
 * office. Any other business: MIN_QUALIFIED_EMPLOYEES or more employees.
 */
export function isQualified(
  firmType: FirmType,
  aumBand?: AumBand | null,
  companySize?: CompanySize | null,
): boolean {
  if (["brokerage", "owner-operator", "family-office"].includes(firmType)) return true;
  if (firmType === "fund") return Boolean(aumBand) && aumBand !== "under-500m";
  const size = COMPANY_SIZES.find((s) => s.value === companySize);
  return Boolean(size) && (size?.minEmployees ?? 0) >= MIN_QUALIFIED_EMPLOYEES;
}
