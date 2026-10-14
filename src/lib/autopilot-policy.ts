export type BatchFilters = {
  maxJobsPerRun: number;
  allowEasyApply: boolean;
  allowCompanyPortals: boolean;
  allowGreenhouseLever: boolean;
  allowWorkday: boolean;
};

export function batchLimit(value: unknown, fallback = 25) {
  const number = Number(value);
  return Number.isFinite(number) && number > 0 ? Math.max(1, Math.min(50, Math.floor(number))) : fallback;
}

export function methodAllowed(method: string, rules: BatchFilters) {
  if (method === "easy_apply") return rules.allowEasyApply;
  if (method === "greenhouse" || method === "lever") return rules.allowGreenhouseLever;
  if (method === "workday") return rules.allowWorkday;
  if (method === "company_portal" || method === "manual") return rules.allowCompanyPortals;
  return false;
}

export function selectBatchItems<T extends { id: string; method: string; blockers?: string[] }>(items: T[], rules: BatchFilters, requestedIds?: string[]) {
  const requested = requestedIds ? new Set(requestedIds) : null;
  return items.filter((item) => (!requested || requested.has(item.id)) && methodAllowed(item.method, rules) && !item.blockers?.length)
    .slice(0, batchLimit(rules.maxJobsPerRun));
}


export function classifiedMethod(stored: string, externalUrl?: string | null) {
  if (!externalUrl || stored === "easy_apply") return stored;
  try {
    const host = new URL(externalUrl).hostname.toLowerCase();
    if (host === "myworkdayjobs.com" || host.endsWith(".myworkdayjobs.com") || host === "myworkdaysite.com" || host.endsWith(".myworkdaysite.com")) return "workday";
    if (host === "greenhouse.io" || host.endsWith(".greenhouse.io") || host === "greenhouse.com" || host.endsWith(".greenhouse.com")) return "greenhouse";
    if (host === "lever.co" || host.endsWith(".lever.co")) return "lever";
  } catch { /* Keep the stored classification when no valid portal URL is available. */ }
  return stored;
}
