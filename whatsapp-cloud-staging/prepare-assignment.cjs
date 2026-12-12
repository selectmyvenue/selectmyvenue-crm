// Server-only preparation helper. No browser imports, network requests, credentials or automatic sending.
// Meta utility template: smv_venue_assignment_v2, en_US, one positional BODY variable.
// A single-line, semicolon-separated list avoids multiline template parameter rejection.
const clean = value => String(value ?? "").replace(/[\s\u0000-\u001f]+/g," ").trim();
const key = value => clean(value).toLowerCase();
const closed = new Set(["cancelled","lost","closed"]);
function normalizeIndiaPhone(value){
  let digits=String(value??"").replace(/\D/g,"");
  if(digits.length===11&&digits[0]==="0")digits=digits.slice(1);
  if(digits.length===10)digits="91"+digits;
  return /^91[6-9]\d{9}$/.test(digits)?digits:null;
}
function formatVenue(v){
  const name=clean(v?.venue_name), address=clean(v?.address);
  if(!name||!address)return null; // No made-up address; require review.
  const parts=[address];
  for(const field of ["area","city","state","pincode"]){
    const part=clean(v[field]);
    if(part&&!key(parts.join(", ")).includes(key(part)))parts.push(part);
  }
  return name+" — "+parts.join(", ");
}
function prepareAssignment({enquiry,assignments,venues,consent,publicVenueIds,now=Date.now()}){
  const phone=normalizeIndiaPhone(enquiry?.mobile);
  if(!phone)return {ok:false,reason:"invalid_recipient"};
  // Consent is a server-verified record bound to this enquiry AND normalized phone.
  if(!consent||consent.granted!==true||consent.revoked_at||String(consent.enquiry_id)!==String(enquiry.id)||normalizeIndiaPhone(consent.phone)!==phone||!consent.granted_at||!Number.isFinite(Date.parse(consent.granted_at))||Date.parse(consent.granted_at)>now)return {ok:false,reason:"consent_required"};
  const active=assignments.filter(a=>String(a.enquiry_id)===String(enquiry.id)&&!closed.has(key(a.assignment_status))&&a.id&&a.venue_id&&a.assigned_at);
  const ids=[...new Set(active.map(a=>String(a.venue_id)))].sort();
  if(!ids.length)return {ok:false,reason:"no_active_assignment"};
  // publicVenueIds must come from the website's authoritative public inventory (smv_public_venues), not the browser.
  const publicIds=new Set(Array.isArray(publicVenueIds)?publicVenueIds.map(String):[]);
  if(ids.some(id=>!publicIds.has(id)||!(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id))))return {ok:false,reason:"public_profile_required"};
  const lines=ids.map(id=>{const details=formatVenue(venues.find(v=>String(v.id)===id));return details?details+" | https://selectmyvenue.com/venue.html?id="+encodeURIComponent(id):null;});
  if(lines.some(line=>!line))return {ok:false,reason:"venue_address_required"};
  const details=lines.map((line,i)=>(i+1)+". "+line).join("; ");
  // Conservative local ceiling, not a claimed Meta limit. Never silently drop venues.
  if(details.length>700)return {ok:false,reason:"manual_review_long_message"};
  // Server must reserve this key uniquely in a durable outbox before transmitting.
  const eventKey=JSON.stringify([String(enquiry.id),active.map(a=>[String(a.id),String(a.assigned_at)]).sort((a,b)=>a[0].localeCompare(b[0]))]);
  return {ok:true,eventKey,payload:{messaging_product:"whatsapp",recipient_type:"individual",to:phone,type:"template",template:{name:"smv_venue_assignment_v2",language:{code:"en_US"},components:[{type:"body",parameters:[{type:"text",text:details}]}]}}};
}
module.exports={prepareAssignment,normalizeIndiaPhone,formatVenue};
