// Use the same typed changes and presentation context as ActiveEffectSheet5e.
export async function changeSummary(effect, contents, escape) {
  const typed = contents(effect.system?.changes);
  const changes = typed.length ? typed : contents(effect.changes);
  const rows = await Promise.all(changes.map(async change => {
    let context;
    try { context = await effect.getSheetChangeContext?.(change); }
    catch { /* A third-party change may have no sheet renderer. */ }
    const label = context?.name || change.key || context?.typeLabel || change.type;
    const value = context?.showValue === false ? undefined : context?.value ?? change.value;
    const text = typeof value === "object" && value !== null ? JSON.stringify(value) : value;
    return [label,text].filter(v=>v != null && v !== "").map(v=>escape(String(v))).join(": ");
  }));
  return rows.filter(Boolean).join("<br>");
}
