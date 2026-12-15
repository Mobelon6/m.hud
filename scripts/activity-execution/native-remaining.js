// Experimental adapter for a verified native invocation clone. No document
// update, prototype patch, private apply, refund, or second Activity.use.
export function remainingCloneTargets(activity,costs=null){
  const item=activity?.item,actor=activity?.actor;
  const live=actor?.items?.get?.(item?.id),liveActivity=live?.system?.activities?.get?.(activity?.id);
  const targets=activity?.consumption?.targets,liveTargets=liveActivity?.consumption?.targets;
  if(!live||live===item||!liveActivity||liveActivity===activity||
     live.uuid!==item.uuid||liveActivity.uuid!==activity.uuid||
     !Array.isArray(targets)||!Array.isArray(liveTargets)||targets===liveTargets||
     targets.length!==liveTargets.length)return null;
  const indexes=costs?costs.map(c=>c.index):targets.map((_,i)=>i);
  if(new Set(indexes).size!==indexes.length)return null;
  for(const index of indexes){
    const t=targets[index],l=liveTargets[index];
    if(!t||!l||t===l||t.parent!==activity||l.parent!==liveActivity||
       typeof t.updateSource!=="function"||typeof t.toObject!=="function"||
       !["activityUses","itemUses","material"].includes(t.type)||
       t.type!==l.type||t.target!==l.target||t.value!==l.value||t.scaling?.mode||l.scaling?.mode)return null;
  }
  return {targets,liveTargets};
}
export async function consumeRemainingOnClone({activity,usageConfig,messageConfig,consume,costs,originalConsume}){
  const pair=remainingCloneTargets(activity,costs);
  if(!pair||!Array.isArray(costs)||!costs.length||typeof originalConsume!=="function")return false;
  const changed=[];
  try{
    for(const cost of costs){
      const target=pair.targets[cost.index],live=pair.liveTargets[cost.index];
      if(!Number.isSafeInteger(cost.from)||!Number.isSafeInteger(cost.to)||cost.to<=0||cost.to>=cost.from||
         Number(target.value)!==cost.from||!consume.resources.includes(cost.index))return false;
      changed.push({target,old:target.toObject().value,live,liveValue:live.value,index:cost.index});
      target.updateSource({value:String(cost.to)});
      if(Number(target.value)!==cost.to||live.value!==changed.at(-1).liveValue||
         activity.consumption.targets[cost.index]!==target)return false;
    }
    usageConfig.consume=consume;
    return await originalConsume.call(activity,usageConfig,messageConfig);
  }finally{
    // Restore only the temporary invocation clone. Native writes and deltas
    // are not reverted. Never retry even if native consume throws.
    for(const entry of changed.reverse())entry.target.updateSource({value:entry.old});
  }
}
