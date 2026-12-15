// Pure classification of facts supplied by the owning native/provider adapter.
// No document reads/writes, hooks, transport, permission grants or rule engine.
export const ACTIVITY_POLICY_DEFAULTS = Object.freeze({
  actionEconomy: "none",
  spellSlots: "gm",
  spellPoints: "gm",
  charges: "gm",
  materials: "gm",
  preparation: "warn",
  conditions: "warn",
  range: "warn"
});
export const ACTIVITY_POLICY_MODES = Object.freeze(["none", "warn", "gm"]);
const categories = Object.keys(ACTIVITY_POLICY_DEFAULTS);
const states = ["clear", "violation", "unknown"];

export function normalizeActivityPolicies(settings) {
  return Object.fromEntries(categories.map(category => {
    const value = settings && Object.hasOwn(settings, category) ? settings[category] : undefined;
    return [category, ACTIVITY_POLICY_MODES.includes(value) ? value : ACTIVITY_POLICY_DEFAULTS[category]];
  }));
}

/**
 * A fact is {category, code, subject, state}. The owning adapter supplies
 * stable code/subject identifiers for the SAME condition, not localized
 * notification text. Only a confirmed violation can cause a warning/request.
 * Unknown or conflicting observations are retained separately; they are not
 * evidence of either a violation or permission to bypass native checks.
 * Facts must already be scoped to this operation and visible to its caller.
 */
export function evaluateActivityPolicies({ policies, facts, isGM = false, gmAvailable = false } = {}) {
  const modes = normalizeActivityPolicies(policies);
  const observations = new Map();
  for (const fact of Array.isArray(facts) ? facts : []) {
    if (!fact || !categories.includes(fact.category) || modes[fact.category] === "none" ||
        typeof fact.code !== "string" || !fact.code.trim() ||
        typeof fact.subject !== "string" || !fact.subject.trim() ||
        !states.includes(fact.state)) continue;
    const { category, code, subject, state } = fact;
    const key = JSON.stringify([category, code, subject]);
    const old = observations.get(key);
    if (!old) observations.set(key, { category, code, subject, state });
    else if (old.state !== state) old.state = "unknown";
  }
  const warnings = [], approvals = [], unknown = [];
  for (const fact of observations.values()) {
    if (fact.state === "unknown") { unknown.push(fact); continue; }
    if (fact.state !== "violation") continue;
    if (isGM === true || modes[fact.category] === "warn") warnings.push(fact);
    else approvals.push(fact);
  }
  // The caller must enforce ordinary document permissions and continue native
  // validation in every branch, including "none". An approval is not a grant.
  const decision = approvals.length ? (gmAvailable === true ? "request" : "unavailable")
    : warnings.length ? "warn" : "none";
  return { decision, warnings, approvals, unknown };
}
