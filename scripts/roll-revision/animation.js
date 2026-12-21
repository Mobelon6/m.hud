// Presentation only: an evaluated extra die, after verified revision commit.
// Never animate the reconstructed pool or draw a die here. DSN's animateRoll
// broadcasts; private/hidden audience verification must be external and live.
export function createRevisionAnimation({currentUser,lookupMessage,dice3d,verifyAudience,onError=()=>{}}={}){
  if([currentUser,lookupMessage,dice3d,verifyAudience,onError].some(fn=>typeof fn!=="function"))
    throw TypeError("Missing animation adapters");
  const attempted=new WeakSet();
  return async function animate({message,extraRoll,revision,committed=false}={}){
    if(committed!==true||!message?.id||!extraRoll||typeof extraRoll!=="object"||
       attempted.has(extraRoll)||lookupMessage(message.id)!==message||
       message.isContentVisible!==true)return false;
    const user=currentUser(),api=dice3d();
    if(!user?.id||(typeof api?.showForRoll!=="function"&&typeof api?.animateRoll!=="function")||
       (user.isGM!==true&&message.isAuthor!==true))return false;
    const values=revision?.pool?.values,index=revision?.added;
    const terms=extraRoll.terms,die=terms?.[0],result=die?.results?.[0];
    if(!Array.isArray(values)||!Number.isSafeInteger(index)||index!==values.length-1||index<1||
       !Array.isArray(terms)||terms.length!==1||die.faces!==20||die.number!==1||
       die.modifiers?.length!==0||die.results?.length!==1||result?.active!==true||
       result.discarded||result.rerolled||!Number.isSafeInteger(result.result)||
       result.result<1||result.result>20||extraRoll.total!==result.result||values[index]!==result.result||
       !Array.isArray(message.whisper)||typeof message.blind!=="boolean")return false;
    // Do not infer raw privacy from whisper or UI visibility. The verifier
    // must establish the actual transport/audience contract and that the
    // existing message update will not also trigger DSN.
    if(verifyAudience({message,user,extraRoll,revision,api})!==true)return false;
    attempted.add(extraRoll);
    try{
      // The original ChatMessage is already in chat. Do not bind the new
      // animation to its ID or ask DSN to redisplay its existing rolls.
      if(typeof api.showForRoll==="function"){
        const recipients=message.whisper.length?[...message.whisper]:null;
        if(message.blind&&!recipients)return false;
        if(recipients&&!message.blind&&message.author?.id&&!recipients.includes(message.author.id))
          recipients.push(message.author.id);
        return (await api.showForRoll(extraRoll,user,true,recipients,false))!==false;
      }
      return await api.animateRoll(extraRoll,message)===true;
    }
    catch(error){try{onError(error);}catch{}return false;}
  };
}
