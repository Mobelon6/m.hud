import { installDiagnostics } from "./client.js";
import { createDiagnosticStorage } from "./storage.js";
import { registerLocalDiagnostics } from "./local-menu.js";

// First manifest entry. Independent of HUD initialization.
export const diagnostics = installDiagnostics();
const storage = createDiagnosticStorage(globalThis, diagnostics);
globalThis.Hooks?.once("init", () => {
  try { storage.register(); }
  catch (error) { diagnostics.capture(error, {origin:"explicit",operation:"diagnostics.storageRegistration"}); }
  try { registerLocalDiagnostics(diagnostics,globalThis,storage); }
  catch (error) { diagnostics.capture(error, {origin:"explicit",operation:"diagnostics.localMenuRegistration"}); }
});
