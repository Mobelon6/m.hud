// Explicit candidate adapter for a verified native consume implementation.
// One owner descriptor, no Activity.use wrapper or replacement of dialog/hooks.
// Do not install in production until real host/authority/provider tests pass.
export function installNativeConsumptionBridge({service,hooks,prototype,expectedConsume,onError=()=>{}}={}){
  if(!service||[service.register,service.observe,service.consume,service.dispose,hooks?.on,hooks?.off,expectedConsume].some(fn=>typeof fn!=="function"))
    throw TypeError("Missing native bridge adapters");
  const descriptor=Object.getOwnPropertyDescriptor(prototype??{},"consume");
  if(!descriptor||descriptor.value!==expectedConsume||!descriptor.writable||!descriptor.configurable)
    throw Error("Native consume owner does not match verified implementation");
  let disposed=false,hook,installed=false;
  const report=e=>{try{onError(e);}catch{}};
  const wrapped=function(config,message,...rest){
    // Calls outside observed native use retain the exact arguments and receiver.
    // Unknown arity must not silently bypass an observed operation.
    return service.consume(this,config,message,function(c,m){return expectedConsume.call(this,c,m,...rest);});
  };
  function dispose(){
    if(disposed)return;disposed=true;
    try{if(hook!=null)hooks.off("dnd5e.preUseActivity",hook);}catch(e){report(e);}
    try{service.dispose();}catch(e){report(e);}
    // Do not undo a later module's wrapper.
    try{if(installed&&Object.getOwnPropertyDescriptor(prototype,"consume")?.value===wrapped)
      Object.defineProperty(prototype,"consume",descriptor);}catch(e){report(e);}
  }
  try{
    if(!service.register())throw Error("Request channel unavailable");
    Object.defineProperty(prototype,"consume",{...descriptor,value:wrapped});installed=true;
    hook=hooks.on("dnd5e.preUseActivity",(activity,config,_dialog,message)=>{
      // Only observe instances whose dispatch actually goes through this
      // verified descriptor. Hooks.call remains synchronous and never waits.
      if(disposed||activity?.consume!==wrapped)return;
      try{service.observe(activity,config,message);}catch(e){report(e);}
    });
  }catch(e){dispose();throw e;}
  return Object.freeze({dispose});
}
