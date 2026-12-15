const fs = require("fs");
const path = require("path");

function sanitizeModuleSource(source) {
  return String(source ?? "")
    .replace(/^\s*import\s+[^;]+;\s*$/gm, "")
    .replace(/^\s*export\s+(?=(?:async\s+)?function\s|const\s|let\s|var\s|class\s)/gm, "");
}

function loadMainOnlySource(root = path.resolve(__dirname, "..")) {
  return sanitizeModuleSource(fs.readFileSync(path.join(root, "scripts", "main.js"), "utf8"));
}

function loadMainHudSource(root = path.resolve(__dirname, "..")) {
  return ["state.js", "native-interface-dock.js", "index.js"]
    .map(name => sanitizeModuleSource(fs.readFileSync(path.join(root, "scripts", "main-hud", name), "utf8")))
    .join("\n\n");
}


function loadInfoCardsSource(root = path.resolve(__dirname, "..")) {
  const layout = sanitizeModuleSource(fs.readFileSync(path.join(root, "scripts", "info-cards", "layout.js"), "utf8"));
  const cards = sanitizeModuleSource(fs.readFileSync(path.join(root, "scripts", "info-cards", "index.js"), "utf8"));
  return `const { layoutInfoCards, snapshotInfoCardLayout, reuseInfoCardLayout } = (() => {\n${layout}\nreturn { layoutInfoCards, snapshotInfoCardLayout, reuseInfoCardLayout };\n})();\n${cards}`;
}

function loadOverlaySource(root = path.resolve(__dirname, "..")) {
  const files = [
    ["token-distance", "index.js"],
    ["movement-range", "index.js"],
    ["movement-ruler", "index.js"],
    ["token-highlighting", "index.js"],
    ["scene-overlay", "turn-indicators.js"],
    ["scene-overlay", "index.js"]
  ];
  return files.map(parts => sanitizeModuleSource(fs.readFileSync(path.join(root, "scripts", ...parts), "utf8"))).join("\n\n");
}

function loadTokenHudSource(root = path.resolve(__dirname, "..")) {
  return sanitizeModuleSource(fs.readFileSync(path.join(root, "scripts", "token-hud", "index.js"), "utf8"));
}

function loadCalendarSyncSource(root = path.resolve(__dirname, "..")) {
  return sanitizeModuleSource(fs.readFileSync(path.join(root, "scripts", "time", "calendar-sync.js"), "utf8"));
}

function loadAreaCompatibilitySource(root = path.resolve(__dirname, "..")) {
  return sanitizeModuleSource(fs.readFileSync(path.join(root, "scripts/compat/dnd5e-area.js"), "utf8"));
}

function loadTargetingSource(root = path.resolve(__dirname, "..")) {
  const source = sanitizeModuleSource(fs.readFileSync(path.join(root, "scripts", "targeting", "index.js"), "utf8"));
  return `const createTargetingSubsystem = (() => {\n${loadAreaCompatibilitySource(root)}\n${source}\nreturn createTargetingSubsystem;\n})();`;
}

function loadSpellPointsSource(root = path.resolve(__dirname, "..")) {
  return sanitizeModuleSource(fs.readFileSync(path.join(root, "scripts/compat/spell-points.js"), "utf8"));
}

function loadRuntimeSource(root = path.resolve(__dirname, "..")) {
  return `${["time/area-lifecycle.js", "compat/timed-cast.js", "compat/transition.js"].map(file => sanitizeModuleSource(fs.readFileSync(path.join(root, "scripts", file), "utf8"))).join("\n")}\n${loadSpellPointsSource(root)}\n\n${loadAreaCompatibilitySource(root)}\n\n${sanitizeModuleSource(fs.readFileSync(path.join(root, "scripts/attack-kind/index.js"), "utf8"))}\n\n${sanitizeModuleSource(fs.readFileSync(path.join(root, "scripts/targeting/area-volume.js"), "utf8"))}\n\n${sanitizeModuleSource(fs.readFileSync(path.join(root, "scripts/targeting/area-preview.js"), "utf8"))}\n\n${loadTargetingSource(root)}\n\n${loadCalendarSyncSource(root)}\n\n${loadInfoCardsSource(root)}\n\n${loadMainOnlySource(root)}\n\n${loadMainHudSource(root)}\n\n${loadTokenHudSource(root)}\n\n${loadOverlaySource(root)}`;
}

module.exports = { loadSpellPointsSource, loadAreaCompatibilitySource, loadMainOnlySource, loadMainHudSource, loadInfoCardsSource, loadOverlaySource, loadTokenHudSource, loadTargetingSource, loadRuntimeSource, sanitizeModuleSource };
