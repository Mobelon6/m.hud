import { installDiagnostics } from "./client.js";

// First manifest entry. No dependency on the main HUD or its initialization.
export const diagnostics = installDiagnostics();
