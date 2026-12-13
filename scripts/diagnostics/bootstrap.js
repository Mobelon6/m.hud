import { installDiagnostics } from "./client.js";

// First manifest entry. No dependency on the main HUD or its initialization.
export const diagnostics = installDiagnostics();

// Separate registration; a probe registration failure must not stop D2 collection.
import { registerDiagnosticProbes } from "./probe-menu.js";
globalThis.Hooks?.once("init", () => {
  try { registerDiagnosticProbes(); }
  catch (error) { diagnostics.capture(error, { origin: "explicit", operation: "diagnostics.probeRegistration" }); }
});

import { registerLocalDiagnostics } from "./local-menu.js";
globalThis.Hooks?.once("init", () => {
  try { registerLocalDiagnostics(diagnostics); }
  catch (error) { diagnostics.capture(error, { origin: "explicit", operation: "diagnostics.localMenuRegistration" }); }
});
