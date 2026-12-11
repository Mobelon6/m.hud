// Compatibility bridge retained for the pre-0.2.460 scene-overlay path.
export {
  MOVEMENT_RULER_DEFAULTS as TRAVELED_PATH_DEFAULTS,
  MOVEMENT_RULER_SETTINGS as TRAVELED_PATH_SETTINGS,
  createMovementRulerSubsystem as createTraveledPathOverlay
} from "../movement-ruler/index.js";
