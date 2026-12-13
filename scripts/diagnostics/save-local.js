// User-initiated local export. Never send diagnostic data to server or OS URL handlers.
export async function saveLocalZip(host, archive, filename, allowed) {
  if (!allowed()) return "denied";
  if (typeof host.showSaveFilePicker === "function") {
    let stream;
    try {
      const file = await host.showSaveFilePicker({
        suggestedName: filename,
        types: [{description: "ZIP archive", accept: {"application/zip": [".zip"]}}]
      });
      if (!allowed()) return "denied";
      stream = await file.createWritable();
      if (!allowed()) {
        await stream.abort();
        return "denied";
      }
      const data = typeof archive === "function" ? await archive() : archive;
      if (!allowed()) { await stream.abort(); return "denied"; }
      await stream.write(data);
      if (!allowed()) {
        await stream.abort();
        return "denied";
      }
      await stream.close();
      return "saved";
    } catch (error) {
      if (stream) { try { await stream.abort(); } catch { /* stream may already be closed */ } }
      if (!stream && error?.name === "AbortError") return "cancelled";
      throw error;
    }
  }
  // Electron may hand blob URLs to the OS rather than downloading them.
  // Never do that in the desktop app. The panel offers a local text backup.
  if (/Electron/i.test(host.navigator?.userAgent ?? "")) return "unavailable";
  const data = typeof archive === "function" ? await archive() : archive;
  if (!allowed()) return "denied";
  const url = host.URL.createObjectURL(new host.Blob([data], {type: "application/zip"}));
  try {
    const anchor = host.document.createElement("a");
    anchor.href = url; anchor.download = filename; anchor.target = "_self";
    host.document.body.append(anchor);
    try { anchor.click(); } finally { anchor.remove(); }
  } finally { host.setTimeout(() => host.URL.revokeObjectURL(url), 30000); }
  return "requested";
}
