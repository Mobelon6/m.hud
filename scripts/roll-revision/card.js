// Keep the DnD5e button immediately before its native popover. The controls
// are siblings, so neither the main button nor its click handler wraps them.
export function mountControls(target,node,kind) {
  const selector=kind==="attack"?".midi-attack-roll":".midi-damage-roll";
  const section=target.querySelector?.(selector);
  const anchor=section?.querySelector(".dice-total")??(!section&&target.querySelector?.("button.dice-roll, .dice-total"));
  if(!anchor||!anchor.parentElement){
    target.append(node);
    return {remove:()=>node.remove(),details:target.querySelector?.(".dice-tooltip")};
  }
  const compact=anchor.matches("button.dice-roll");
  const details=compact?anchor.nextElementSibling:(section??anchor.closest(".dice-roll"))?.querySelector(".dice-tooltip");
  const parent=anchor.parentElement;
  const name="--dio-"+kind;
  anchor.style.setProperty("anchor-name",name);
  node.style.setProperty("position-anchor",name);
  node.classList.add("dio-in-result");
  parent.classList.add("dio-result-row");
  parent.append(node);
  return {details,compact:compact?anchor:null,remove(){
    node.remove();
    anchor.style.removeProperty("anchor-name");
    if(!parent.querySelector(".dio-in-result"))parent.classList.remove("dio-result-row");
  }};
}

export function mountPool(details,node,pool,button,tr,document,compact){
  const list=details?.querySelector(".dice-rolls");
  const original=compact?.querySelector(".d20die");
  const strip=original?document.createElement("ol"):null;
  const holder=list?document.createElement("ol"):null;
  if(holder){
    holder.className="dice-rolls dio-dice-pool";
    list.before(holder);
    list.classList.add("dio-replaced-dice");
  }
  if(strip){
    // Sibling overlay keeps native popover adjacency and avoids nested buttons.
    strip.className="dice-rolls dio-dice-pool dio-inline-pool";
    compact.parentElement.append(strip);
    original.classList.add("dio-replaced-dice");
  }
  function add(parent,value,index){
    const die=button(String(value),{kind:"select",index},pool.selected===index);
    die.className="dio-revision-die";
    die.setAttribute("aria-label",tr("ChooseDie")+" "+(index+1)+": "+value);
    die.title=tr("ChooseDie");
    if(parent===node){node.append(die);return;}
    const li=document.createElement("li");
    li.className="roll die d20";
    li.append(die);parent.append(li);
  }
  pool.values.forEach((value,index)=>{
    if(holder)add(holder,value,index);
    if(strip)add(strip,value,index);
    if(!strip&&!holder)add(node,value,index);
  });
  let observer;
  if(strip&&typeof ResizeObserver==="function"){
    // Scroll only the strip, never the chat history or the page.
    observer=new ResizeObserver(()=>{
      const chosen=strip.children[pool.selected];
      if(!chosen||!strip.clientWidth)return;
      const left=chosen.offsetLeft,right=left+chosen.offsetWidth;
      if(left<strip.scrollLeft)strip.scrollLeft=left;
      else if(right>strip.scrollLeft+strip.clientWidth)strip.scrollLeft=right-strip.clientWidth;
    });
    observer.observe(strip);
  }
  return ()=>{
    observer?.disconnect();
    strip?.remove();original?.classList.remove("dio-replaced-dice");
    holder?.remove();list?.classList.remove("dio-replaced-dice");
  };
}
