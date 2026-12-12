// STAGING ONLY. No caller is connected to the CRM. Never import in browser.
// The caller must atomically reserve the outbox event and recheck consent before invoking.
// Do not retry uncertain responses; reconcile through provider status/manual review.
async function submitPrepared({prepared, config={}, fetchImpl=globalThis.fetch}){
  if(config.enabled!==true)return {status:"disabled"};
  if(!prepared?.ok||!prepared.eventKey)return {status:"blocked",reason:"invalid_preparation"};
  const p=prepared.payload, template=p?.template;
  const components=template?.components, params=components?.[0]?.parameters;
  if(p?.messaging_product!=="whatsapp"||p.recipient_type!=="individual"||p.type!=="template"||!/^91[6-9]\d{9}$/.test(p.to??"")||template?.name!=="smv_venue_assignment_v3"||template.language?.code!=="en_US"||components?.length!==1||components[0].type!=="body"||params?.length!==1||params[0].type!=="text"||typeof params[0].text!=="string"||!params[0].text.trim()||params[0].text.length>700||/[\r\n]/.test(params[0].text))return {status:"blocked",reason:"invalid_payload"};
  if(config.mode!=="test"&&config.mode!=="production")return {status:"blocked",reason:"invalid_mode"};
  if(config.mode==="test"&&(!Array.isArray(config.allowedTestRecipients)||!config.allowedTestRecipients.includes(p.to)))return {status:"blocked",reason:"test_recipient_not_allowed"};
  if(config.mode==="production"&&config.productionApproved!==true)return {status:"blocked",reason:"production_not_approved"};
  if(!/^v\d+\.\d+$/.test(config.apiVersion??"")||!/^\d{5,25}$/.test(config.phoneNumberId??"")||typeof config.token!=="string"||!config.token.trim()||/\s/.test(config.token))return {status:"blocked",reason:"missing_configuration"};
  if(!params[0].text.split(" ; ").every(link=>/^https:\/\/selectmyvenue\.com\/venue\.html\?id=[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(link)))return {status:"blocked",reason:"invalid_profile_links"};
  const url="https://graph.facebook.com/"+config.apiVersion+"/"+config.phoneNumberId+"/messages";
  try{
    // Strictly construct the outgoing payload; do not forward arbitrary input keys.
    const body={messaging_product:"whatsapp",recipient_type:"individual",to:p.to,type:"template",template:{name:template.name,language:{code:"en_US"},components:[{type:"body",parameters:[{type:"text",text:params[0].text}]}]}};
    const response=await fetchImpl(url,{method:"POST",redirect:"error",headers:{"Authorization":"Bearer "+config.token,"Content-Type":"application/json"},body:JSON.stringify(body),signal:AbortSignal.timeout(10000)});
    const result=await response.json().catch(()=>null);
    if(response.ok&&typeof result?.messages?.[0]?.id==="string"&&result.messages[0].id.startsWith("wamid."))return {status:"accepted",messageId:result.messages[0].id};
    if(response.status>=400&&response.status<500&&response.status!==408&&response.status!==429&&Number.isInteger(result?.error?.code))return {status:"rejected",providerCode:result.error.code};
    return {status:"uncertain",reason:"provider_response"};
  }catch{return {status:"uncertain",reason:"transport_error"};}
}
module.exports={submitPrepared};
