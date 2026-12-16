// Public Foundry User.query adapter. Registration is owned by the request service.
// The live host must establish context.user; no payload identity or socket fallback.
export function createActivityRequestChannel({
  queries, queryName, currentUser, activeGM, lookupUser, handler, timeoutMs
}={}) {
  if(!queries || typeof queryName!=="string" || !/^dio-combat-hud\.[A-Za-z][A-Za-z0-9]*$/.test(queryName) ||
    [currentUser,activeGM,lookupUser,handler].some(fn=>typeof fn!=="function") ||
    !Number.isSafeInteger(timeoutMs) || timeoutMs<=0 || timeoutMs>2147483647)
    throw new TypeError("Missing query adapters or explicit timeout");
  const live=user=>Boolean(user?.id && user.active===true && lookupUser(user.id)===user);
  function allowed(sender,recipient,kind) {
    if(!live(sender)||!live(recipient)||sender===recipient)return false;
    const gm=activeGM();
    if(kind==="submit"||kind==="cancel")
      return sender.isGM===false && recipient.isGM===true && recipient===gm;
    if(kind==="decision"||kind==="terminal")
      return sender.isGM===true && sender===gm && recipient.isGM===false;
    return false;
  }
  async function receive(data,context) {
    if(queries[queryName]!==receive || !allowed(context?.user,currentUser(),data?.kind))
      return {status:"rejected"};
    return handler(data,context);
  }
  function register() {
    if(queries[queryName]===receive)return true;
    if(queryName in queries)return false;
    queries[queryName]=receive;
    return true;
  }
  function dispose() {
    if(queries[queryName]!==receive)return false;
    delete queries[queryName];return true;
  }
  async function query(recipient,data) {
    if(queries[queryName]!==receive || !allowed(currentUser(),recipient,data?.kind) ||
        typeof recipient.query!=="function")return {status:"rejected"};
    // Native timeout bounds the network call, not the GM's decision time.
    return recipient.query(queryName,data,{timeout:timeoutMs});
  }
  return Object.freeze({register,dispose,query});
}
