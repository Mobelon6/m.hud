// Backward-compatible bridge for the former scene-overlay token presentation module.
// The callout-card/silhouette implementation now lives in scripts/info-cards/.
export { createInfoCardsSubsystem as createTokenOverlay } from "../info-cards/index.js";
