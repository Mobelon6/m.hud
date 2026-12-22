// Composite the painted title, sender and header over the card's theme.
function background(element) {
  const layers = [];
  let painted = false;
  for (let node = element; node; node = node.parentElement) {
    const css = getComputedStyle(node);
    const color = css.backgroundColor;
    const match = /^rgba?\((.+)\)$/.exec(color);
    if (!match) continue;
    const [r,g,b,a=1] = match[1].split(",").map(Number);
    if (!a) continue;
    if (node.closest(".message-header, .message-sender")) painted = true;
    layers.push([r,g,b,a]);
    if (a === 1) break;
  }
  if (!painted) return null;
  let rgb = element.closest(".theme-light, .theme-dark")?.classList.contains("theme-light")
    ? [240,235,225] : [32,32,38];
  for (const layer of layers.reverse()) {
    rgb = rgb.map((v,i)=>layer[i]*layer[3]+v*(1-layer[3]));
  }
  return rgb;
}

function ink(element) {
  const rgb = background(element);
  if (!rgb) return null;
  const [r,g,b] = rgb.map(v=>{
    const c = v/255;
    return c <= .04045 ? c/12.92 : ((c+.055)/1.055)**2.4;
  });
  const luminance = .2126*r + .7152*g + .0722*b;
  return (luminance+.05)/.05 >= 1.05/(luminance+.05) ? "black" : "white";
}

export function installChatContrast() {
  const pending = new Set();
  let frame = 0;
  function schedule(root) {
    if (!root?.querySelectorAll) return;
    pending.add(root);
    if (frame) return;
    frame = requestAnimationFrame(()=>{
      frame = 0;
      const targets = new Set();
      for (const container of pending) {
        if (container.isConnected === false) continue;
        for (const sender of container.querySelectorAll(".message-sender")) {
          targets.add(sender.querySelector(".name-stacked .title, .name-stacked > .name, .sender-name") ?? sender.querySelector(".name-stacked") ?? sender);
        }
      }
      pending.clear();
      const colors = Array.from(targets, node=>[node,ink(node)]);
      for (const [node,color] of colors) {
        if (color) node.dataset.dioSenderInk = color;
        else delete node.dataset.dioSenderInk;
      }
    });
  }
  for (const hook of ["renderChatMessageHTML","dnd5e.renderChatMessage","renderChatLog"])
    Hooks.on(hook, (_message, root)=>schedule(root));
  Hooks.on("updateUser", (_user, changes)=>{ if ("color" in changes) schedule(document); });
  if (typeof document === "undefined" || !document.body || typeof MutationObserver !== "function") return;
  const themes = new MutationObserver(()=>schedule(document));
  for (const node of [document.body,document.documentElement]) {
    themes.observe(node,{attributes:true,attributeFilter:["class","data-theme"]});
  }
  schedule(document);
}
