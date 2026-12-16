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
  return {details,remove(){
    node.remove();
    anchor.style.removeProperty("anchor-name");
    if(!parent.querySelector(".dio-in-result"))parent.classList.remove("dio-result-row");
  }};
}

export function mountPool(details,node,pool,button,tr,document) {
  const list=details?.querySelector(".dice-rolls");
  const holder=list?document.createElement("ol"):node;
  if(list){
    holder.className="dice-rolls dio-dice-pool";
    list.before(holder);
    list.classList.add("dio-replaced-dice");
  }
  pool.values.forEach((value,index)=>{
    const selected=pool.selected===index;
    const die=button(String(value),{kind:"select",index},selected);
    die.className="dio-revision-die";
    die.setAttribute("aria-label",tr("ChooseDie")+" "+(index+1)+": "+value);
    die.title=tr("ChooseDie");
    if(!list)node.append(die);
    else{
      const li=document.createElement("li");
      li.className="roll die d20";
      li.append(die);holder.append(li);
    }
  });
  return ()=>{if(list){holder.remove();list.classList.remove("dio-replaced-dice");}};
}
