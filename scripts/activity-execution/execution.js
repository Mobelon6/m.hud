// Explicit composition; no global wrapper, hooks, settings, or production
// registration. Caller establishes the native/provider and authority contracts.
import {createNativeInvocationTracker} from "./native-invocation.js";
import {createNativeExceptionBinding} from "./native-binding.js";
import {nativeConsumptionFacts} from "./native-facts.js";
import {evaluateActivityPolicies} from "./policy.js";
import {createActivityRequests} from "./requests.js";

export function createActivityExecution({
  environment,verifyNative,verifyMidi,verifyGMPath,verifyRemaining,readPolicies,
  readActivationTypes,currentUser,lookupUser,activeGM,notify=()=>{},onError=()=>{},
  ...requestAdapters
}={}){
  if([verifyGMPath,readPolicies,readActivationTypes,currentUser,lookupUser,activeGM,notify,onError].some(fn=>typeof fn!=="function"))
    throw TypeError("Missing execution adapters");
  const tracker=createNativeInvocationTracker({environment,verifyNative,verifyMidi});
  const claims=new WeakMap();
  const report=e=>{try{onError(e);}catch{}};
  const notice=data=>{try{notify(data);}catch(e){report(e);}};
  const binding=createNativeExceptionBinding({currentUser,lookupUser,readPolicies,readActivationTypes,verifyRemaining,
    verifyPath:args=>{
      if(args.side==="gm"){
        // No workflow or client path assertion in the wire DTO. GM must
        // independently confirm that the environment can support this path.
        const env=environment();
        return env?.systemId==="dnd5e"&&["5.3.3","6.0.5"].includes(env.systemVersion)&&
          env.foundryGeneration===14&&env.spellPointsActive===false&&
          (env.midiActive===false||env.midiActive===true&&env.midiVersion==="14.7.4"&&env.systemVersion==="6.0.5")&&
          verifyGMPath(args)===true;
      }
      const c=claims.get(args.config);
      return Boolean(c&&tracker.isCurrent(args.activity,args.config,c.message,c.token));
    }});
  const requests=createActivityRequests({...requestAdapters,currentUser,lookupUser,activeGM,
    inspect:binding.inspectGM,onError});
  let enabled=false,disposed=false;
  function register(){if(disposed)return false;if(enabled)return true;enabled=requests.register();return enabled;}
  function observe(activity,config,message){return enabled&&!disposed&&tracker.observe(activity,config,message);}
  // This is the boundary BEFORE native consumption. Return the original
  // updates object to the original awaiting use, or false to abort that use.
  // Never return the lifecycle envelope to DnD5e or replay use().
  async function consume(activity,config,message,original){
    if(typeof original!=="function")throw TypeError("Missing original native consume");
    const native=()=>original.call(activity,config,message);
    if(!tracker.has(config))return native(); // untouched unsupported/ordinary path
    if(!enabled||disposed)return false;
    const token=tracker.claim(activity,config,message);
    if(!token)return false; // includes duplicate or changed invocation/provider
    const user=currentUser();
    claims.set(config,{token,message});
    try{
      const observation=nativeConsumptionFacts(activity,config,{nativePath:true,
        activationTypes:readActivationTypes(),initialConsume:token.initialConsume});
      const policy=evaluateActivityPolicies({policies:readPolicies(),facts:observation.facts,
        isGM:user?.isGM===true,gmAvailable:Boolean(activeGM())});
      if(policy.warnings.length)notice({kind:"warnings",facts:policy.warnings});
      if(!policy.approvals.length)return await native();
      if(policy.decision==="unavailable"){
        notice({kind:"unavailable"});return false;
      }
      const request=binding.capture({activity,usageConfig:config,messageConfig:message,
        initialConsume:token.initialConsume,originalConsume:original});
      // A confirmed request cannot degrade into native execution if this
      // subset has no safe continuation (mixed costs, provider, preparation).
      if(!request){notice({kind:"unsupported",facts:policy.approvals});return false;}
      const handle=requests.start(config,request);
      const outcome=await handle.result;
      return outcome.state==="completed"?outcome.result:false;
    }catch(error){
      requests.cancel(config);report(error);return false;
    }finally{claims.delete(config);}
  }
  function dispose(){disposed=true;enabled=false;requests.dispose();}
  return Object.freeze({register,observe,consume,cancel:requests.cancel,reconcile:requests.reconcile,
    refresh:requests.refresh,renderChat:requests.renderChat,deleteChat:requests.deleteChat,dispose});
}
