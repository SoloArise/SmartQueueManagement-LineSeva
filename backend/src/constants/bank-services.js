export const BANK_SERVICE_TYPES = ["deposit", "withdrawal", "account_opening"];

/** Default avg minutes per banking service (override per-org via organization.bankServiceMinutes). */
export const DEFAULT_BANK_SERVICE_MINUTES = {
  deposit: 8,
  withdrawal: 6,
  account_opening: 25,
};

export function normalizeBankServiceType(raw) {
  if (!raw || typeof raw !== "string") return null;
  const s = raw.trim().toLowerCase().replace(/\s+/g, "_");
  if (s === "accountopening" || s === "account-opening") return "account_opening";
  if (BANK_SERVICE_TYPES.includes(s)) return s;
  return null;
}

export function bankAvgMinutes(org, serviceType) {
  const fallback =
    org?.bankServiceMinutes?.[serviceType] ??
    DEFAULT_BANK_SERVICE_MINUTES[serviceType] ??
    org?.avgServiceMinutes ??
    5;
  return Number(fallback);
}
