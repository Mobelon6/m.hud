// Legacy composition bridge. Since 0.2.460 main.js creates the independent
// token-distance, movement-range, movement-ruler, token-highlighting and
// info-card subsystems directly. This factory remains only for compatibility
// with older internal imports and must not become the owner of their state.
import { createInfoCardsSubsystem } from "../info-cards/index.js";
import { createTokenDistanceSubsystem } from "../token-distance/index.js";
import { createMovementRangeSubsystem } from "../movement-range/index.js";
import { createMovementRulerSubsystem } from "../movement-ruler/index.js";
import { createTokenHighlightingSubsystem } from "../token-highlighting/index.js";
import { createTurnIndicatorOverlay } from "./turn-indicators.js";

export function createSceneOverlaySubsystem(deps) {
  const movementRuler = createMovementRulerSubsystem(deps.traveledPath);
  const highlighting = createTokenHighlightingSubsystem({
    MODULE_ID: deps.infoCards?.MODULE_ID ?? deps.distance?.MODULE_ID,
    moduleSetting: deps.infoCards?.moduleSetting ?? deps.movement?.moduleSetting
  });
  const infoCards = createInfoCardsSubsystem({
    ...deps.infoCards,
    routeAvoidanceZones: () => movementRuler.screenAvoidanceZones(),
    onPresentationSettingChange: () => highlighting.syncSetting()
  });
  const distance = createTokenDistanceSubsystem({
    ...deps.distance,
    MODULE_ID: deps.distance?.MODULE_ID ?? deps.infoCards?.MODULE_ID,
    createOutlineFilter: color => highlighting.createOutlineFilter(color)
  });
  const movement = createMovementRangeSubsystem(deps.movement);
  const turn = createTurnIndicatorOverlay(deps.turn);

  return Object.freeze({
    token: infoCards,
    infoCards,
    highlighting,
    distance,
    movement,
    turn,
    traveledPath: movementRuler,
    onCanvasReady() {
      infoCards.onCanvasReady();
      highlighting.onCanvasReady();
      movement.clear();
      distance.onCanvasReady();
      turn.onCanvasReady();
      movementRuler.onCanvasReady();
    },
    onCanvasTearDown() {
      infoCards.onCanvasTearDown();
      highlighting.onCanvasTearDown();
      movement.clear();
      distance.onCanvasTearDown();
      turn.onCanvasTearDown();
      movementRuler.onCanvasTearDown();
    },
    onCanvasPan() {
      infoCards.onCanvasPan();
      distance.onCanvasPan();
    },
    onWindowResize() {
      infoCards.onWindowResize();
      distance.scheduleDistanceRefresh();
    }
  });
}
