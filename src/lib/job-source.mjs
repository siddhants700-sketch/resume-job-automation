/** @type {Array<[RegExp, string]>} */
const sourceLabels = [
  [/^sample/i, "Sample data"],
  [/linkedin/i, "LinkedIn"],
  [/remoteok/i, "RemoteOK"],
  [/remotive/i, "Remotive"],
  [/arbeitnow/i, "Arbeitnow"],
  [/jobicy/i, "Jobicy"],
  [/muse/i, "The Muse"],
  [/serpapi|google jobs/i, "Google Jobs"],
  [/greenhouse/i, "Greenhouse"],
  [/lever/i, "Lever"],
  [/workday/i, "Workday"],
  [/google/i, "Google"],
  [/bing/i, "Bing"]
];

/**
 * @param {string | null | undefined} source
 * @returns {string}
 */
export function friendlySourceLabel(source) {
  const value = String(source || "").trim();
  if (!value) return "Job board";

  const siteName = value.split(/\s+via\s+/i)[0].trim();
  for (const [pattern, label] of sourceLabels) {
    if (pattern.test(siteName)) return label;
  }

  const cleaned = siteName.replace(/\s+(no-key crawler|direct public crawler|guest jobs api|crawler|api)$/i, "").trim();
  return cleaned || "Job board";
}
