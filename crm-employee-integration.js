'use strict';
window.startEmployeeIntegration=async function(client){
 if(window.smvEmployeeIntegrationStarted)return;window.smvEmployeeIntegrationStarted=true;
 const controls=document.querySelector('.crm-header-actions'),state=document.createElement('span');
 const link=document.createElement('a');link.href='employees.html';link.target='_blank';link.rel='noopener';link.className='account-password-btn';link.textContent='Employees';controls?.prepend(link);state.style.cssText='font-size:11px;color:#087f74';state.textContent='Connecting live updates…';controls?.prepend(state);
 let pending=false,timer,loading=false,connected=false,lastSync=0;
 const editing=()=>!!document.querySelector('#leadModal:not([hidden]),#addEnquiryModal:not([hidden]),.editing,.crm-floating-overlay,#venueModal:not([hidden]),#venueAssignmentModal:not([hidden]),#smvVenueHistoryModal:not([hidden])');
 function showState(){state.textContent=!navigator.onLine?'Offline · showing saved workspace':pending&&editing()?'Updates waiting · finish editing':loading?'Syncing leads…':connected?'● Live lead updates':'Reconnecting · automatic refresh';}
 async function reload(){pending=true;if(loading||document.hidden||!navigator.onLine||editing()){showState();return;}pending=false;loading=true;showState();try{await window.loadEnquiries?.();lastSync=Date.now();}finally{loading=false;showState();}}
 const schedule=()=>{clearTimeout(timer);timer=setTimeout(reload,600);};window.addEventListener('online',schedule);window.addEventListener('offline',showState);document.addEventListener('visibilitychange',()=>{if(!document.hidden&&(pending||Date.now()-lastSync>90000))schedule();});setInterval(()=>{if(!document.hidden&&(pending||Date.now()-lastSync>90000))reload();},15000);
 try{await client.realtime.setAuth((await client.auth.getSession()).data.session?.access_token);client.channel('master-employee-leads').on('postgres_changes',{event:'*',schema:'public',table:'customer_enquiries'},event=>{
   if(event?.eventType==='INSERT'&&event.new?.vendor_meta_id){
     const note=document.querySelector('[data-intake-note]');
     if(note)note.textContent='New vendor lead';
   }
   pending=true;schedule();
 }).subscribe(s=>{connected=s==='SUBSCRIBED';showState();});}catch(e){console.warn('Live connection unavailable; automatic refresh remains enabled.',e);}
};

(function(){
 let installed=false,assignedMode=false,selectedNow=new Set(),selectionLeadId='',smvSelectionTouched=false;const clean=v=>v==null?'':String(v).trim(),norm=v=>clean(v).toLowerCase();
 // Expose only read-only matching operations; no assignment or geocode writes.
 window.SMVMatchingEngine=Object.freeze({
   score:(lead,venue)=>smartMatch(venue,lead),
   tier:smvMatchTier,
   rank:(lead,venues)=>venues.map(v=>({v,m:smartMatch(v,lead)})).sort(smvCompareMatches),
   readiness:(lead,venue)=>smvReadiness(venue,lead),
   suggest:(lead,venues,assigned=[])=>smvShortlist(lead,venues,new Set(assigned.map(String))),
   requirements:smvLeadSpec,
   completeness:smvCompleteness,
   criticalMissing:smvCriticalMissing
 });
 if(document.body?.classList?.contains('employee-page'))return;
 function leads(){try{return Array.isArray(allLeads)?allLeads:[];}catch(_){return[];}}
 function assignments(){try{return Array.isArray(allVenueAssignments)?allVenueAssignments:[];}catch(_){return[];}}
 function assignedIds(){return new Set(assignments().filter(a=>norm(a.assignment_status)!=='cancelled').map(a=>String(a.enquiry_id)));}
 function fmtDate(v){if(!v)return '—';const d=new Date(v);return Number.isNaN(d.getTime())?clean(v):d.toLocaleDateString('en-GB',{day:'2-digit',month:'short',year:'numeric'});}
 function notes(l){return [l?.requirements,l?.internal_notes,l?.contact_remark].map(clean).filter(Boolean).join('\n');}
 function extract(l,res){const t=notes(l);for(const re of res){const m=t.match(re);if(m&&clean(m[1]))return clean(m[1]);}return '';}
 function food(l){const s=smvLeadSpec(l);if(s.mealPackage)return clean(l.food_preference);return s.veg&&s.nonveg?'Veg & Non-Veg':s.nonveg?'Non-Veg':s.veg?'Veg':'';}
 function rooms(l){const n=smvLeadSpec(l).rooms;return n?String(n):'';}
 function venueType(l){return clean(l?.venue_type)||extract(l,[/venue\s*type\s*[:\-]\s*([^\n|,]+)/i,/looking\s+for\s+(?:a|an)?\s*([^\n|,]*(?:banquet|farm\s*house|farmhouse|hotel|resort|lawn|party\s*hall|marriage\s*garden|rooftop|restaurant))/i]);}
 function message(l){if(!l)return '';const spec=smvLeadSpec(l);const x=['New Lead from SelectMyVenue.com',''];if(spec.occasion)x.push('Event: '+spec.occasion);if(clean(l.event_date))x.push('Event Date: '+fmtDate(l.event_date));if(spec.guests)x.push('Guests: '+spec.guests);const vt=spec.venueType,f=food(l),r=rooms(l);if(vt)x.push('Venue Type- '+vt);if(f)x.push('Food- '+f);if(r)x.push('Rooms Req- '+r);if(spec.location)x.push('Preferred location: '+spec.location);if(spec.budget)x.push('Budget per person: ₹'+spec.budget);if(spec.totalBudget)x.push('Total event budget: ₹'+spec.totalBudget+' (package quote to confirm)');if(spec.parking)x.push('Parking required');if(spec.lawn)x.push('Outdoor/lawn preferred');if(spec.indoor)x.push('Indoor preferred');if(clean(l.customer_name))x.push('Name- '+clean(l.customer_name));if(clean(l.mobile))x.push('Contact: '+clean(l.mobile));x.push('','Please contact the customer and update us on the status.','','*Select My Venue*','Relevant Enquiries. Better Bookings.');return x.join('\n');}
 function currentAssignmentLead(){try{if(assignmentCurrentLead)return assignmentCurrentLead;}catch(_){}try{if(currentLead)return currentLead;}catch(_){}return null;}
 function assignedVenueWhatsAppPhone(){
  const raw=clean(currentAssignmentLead()?.mobile).replace(/\D/g,'');
  if(raw.length===10)return '91'+raw;
  if(raw.length===11&&raw.startsWith('0'))return '91'+raw.slice(1);
  if(raw.length===12&&raw.startsWith('91'))return raw;
  return '';
 }
 if(document.documentElement.dataset.smvAssignedVenueWaDelegated!=='1'){
  document.documentElement.dataset.smvAssignedVenueWaDelegated='1';
  document.addEventListener('click',event=>{
   const button=event.target.closest?.('[data-assigned-venue-whatsapp]');
   if(!button)return;
   event.preventDefault();event.stopImmediatePropagation();
   const phone=assignedVenueWhatsAppPhone();
   if(!phone){alert('Customer mobile number is missing or invalid.');return;}
   const text=typeof buildCustomerAssignmentMessage==='function'?buildCustomerAssignmentMessage(currentAssignmentLead()?.id):'';
   if(!text){alert('Assigned venue details unavailable. Refresh before sending.');return;}
   window.open('https://wa.me/'+phone+'?text='+encodeURIComponent(text),'_blank','noopener,noreferrer');
  },true);
 }
 function fillMessage(){
   const modal=document.getElementById('venueAssignmentModal'),ta=document.getElementById('venueAssignmentNote');
   if(!modal||modal.hidden||!ta)return;
   const l=currentAssignmentLead();if(!l)return;
   const txt=message(l);
   if(ta.dataset.smvLead!==String(l.id)||!ta.value.trim()||ta.value===ta.dataset.smvGenerated){
     ta.value=txt;ta.dataset.smvLead=String(l.id);ta.dataset.smvGenerated=txt;
   }
   ta.rows=10;
   const note=ta.closest('.venue-assignment-note');
   if(note){
     note.classList.add('smv-message-floating');
     const label=note.querySelector('label');
     if(label)label.textContent='WHATSAPP LEAD MESSAGE / INTERNAL NOTE';
     if(!document.getElementById('smvMessageClose')){
       const close=document.createElement('button');
       close.id='smvMessageClose';close.type='button';close.className='smv-message-close';
       close.setAttribute('aria-label','Close message preview');close.textContent='×';
       close.onclick=()=>note.classList.remove('smv-message-open');
       note.prepend(close);
     }
   }
   let tools=document.getElementById('smvMessageTools');
   if(!tools){
     tools=document.createElement('div');
     tools.id='smvMessageTools';tools.className='smv-message-tools';
     tools.innerHTML='<button type="button" id="smvCopyLead">Copy WhatsApp Lead</button><button type="button" id="smvPreviewLead">Preview / Edit</button>';
     const toolbar=document.querySelector('#venueAssignmentModal .venue-assignment-toolbar');
     if(toolbar)toolbar.appendChild(tools);
     else document.getElementById('assignmentRequirementSummary')?.insertAdjacentElement('afterend',tools);
     tools.querySelector('#smvCopyLead').onclick=async()=>{
       const copy=tools.querySelector('#smvCopyLead');
       try{await navigator.clipboard.writeText(ta.value);copy.textContent='Copied ✓';setTimeout(()=>copy.textContent='Copy WhatsApp Lead',1400);}
       catch(_){if(note)note.classList.add('smv-message-open');ta.focus();ta.select();}
     };
     tools.querySelector('#smvPreviewLead').onclick=()=>{
       if(note)note.classList.toggle('smv-message-open');
       if(note?.classList.contains('smv-message-open'))setTimeout(()=>ta.focus(),0);
     };
   }
 }
 function count(key){if(key==='all')return leads().length;if(key==='assigned')return assignedIds().size;return leads().filter(l=>norm(l.status)===key).length;}
 function standardFilter(key){assignedMode=false;const s=document.getElementById('statusFilter');if(s){s.value=key==='all'?'all':key;s.dispatchEvent(new Event('change',{bubbles:true}));}try{applyFilters();}catch(_){}}
 window.smvAssignedFilterIds=()=>assignedMode?assignedIds():null;
 function assignedFilter(){standardFilter('all');assignedMode=true;applyFilters();}
 function renderCards(){const b=document.getElementById('leadWorkViews');if(!b)return;const defs=[['all','All leads'],['new','New leads'],['interested','Interested'],['converted','Call Back'],['follow-up','Follow-up'],['not-pick','No Pick'],['assigned','Assigned']];b.innerHTML=defs.map(([k,l])=>`<button type="button" data-simple-status="${k}" aria-pressed="${k==='all'}"><span>${l}</span><strong>${count(k)}</strong></button>`).join('');b.querySelectorAll('button').forEach(btn=>btn.onclick=()=>{b.querySelectorAll('button').forEach(x=>x.setAttribute('aria-pressed','false'));btn.setAttribute('aria-pressed','true');btn.dataset.simpleStatus==='assigned'?assignedFilter():standardFilter(btn.dataset.simpleStatus);});}
 function refreshCards(){document.querySelectorAll('#leadWorkViews [data-simple-status]').forEach(b=>{const n=b.querySelector('strong');if(n)n.textContent=count(b.dataset.simpleStatus);});}
 function smvText(v){return clean(v).toLowerCase();}
 function smvPretty(v){return clean(v).replace(/_/g,' ').replace(/\b[a-z]/g,c=>c.toUpperCase());}
 function smvTokens(v){return smvText(v).split(/[^a-z0-9]+/).filter(x=>x.length>2);}
 function smvLocationTokens(v){
   return smvText(v)
     .replace(/pritampura/g,'pitampura')
     .replace(/gurugram/g,'gurgaon')
     .replace(/\bsec(?:tor)?[ .-]*(\d+[a-z]?)\b/g,' sector$1 ')
     .replace(/\bphase[ .-]*(\d+[a-z]?)\b/g,' phase$1 ')
     .split(/[^a-z0-9]+/)
     .filter(x=>x&& !['delhi','ncr','new','gurgaon','gurugram','noida','greater','faridabad','ghaziabad','manesar','near','road','extension','ext'].includes(x) && (x.length>2||/^(?:sector|phase)\d+[a-z]?$/.test(x)));
 }
 function smvVenueTypeFamily(x){const t=smvText(x);if(/farm\s*house|farmhouse/.test(t))return"farmhouse";if(/banquet|party\s*hall|marriage\s*hall/.test(t))return"banquet";if(/hotel/.test(t))return"hotel";if(/resort/.test(t))return"resort";if(/lawn|garden|marriage\s*garden/.test(t))return"lawn";if(/rooftop/.test(t))return"rooftop";if(/restaurant/.test(t))return"restaurant";return t;}
 function smvRegion(x){const t=smvText(x);if(/gurugram|gurgaon|manesar/.test(t))return"gurgaon";if(/greater noida|greaternoida/.test(t))return"greater noida";if(/\bnoida\b/.test(t))return"noida";if(/faridabad/.test(t))return"faridabad";if(/ghaziabad/.test(t))return"ghaziabad";if(/delhi ncr|ncr/.test(t))return"delhi ncr";if(/delhi/.test(t))return"delhi";return"";}
 function smvLocationOptions(l){
   const preferred=clean(l?.preferred_area),city=clean(l?.preferred_city||l?.location),raw=notes(l),out=[];
   const add=(value,source)=>{const text=clean(value);if(!text)return;text.split(/\s*(?:,|\/|\bor\b|\band\b|&)\s*/i).map(clean).filter(Boolean).forEach(part=>{const normalized=part.replace(/^(?:delhi|new delhi|delhi ncr)\s*[-:]\s*/i,'').trim();if(!normalized)return;const key=normalized.toLowerCase().replace(/\s+/g,' ');if(!out.some(x=>x.key===key))out.push({text:normalized,source,key});});};
   add(preferred,'primary');
   const rules=[
     ['south delhi',/\bsouth\s*delhi\b/i],['kalka ji',/\bkalka\s*ji\b/i],['lajpat nagar',/\blajpat\s*nagar\b/i],['greater kailash',/\bgreater\s*kailash\b/i],
     ['saket',/\bsaket\b/i],['chattarpur',/\bchh?att?arpur\b/i],['vasant kunj',/\bvasant\s*kunj\b/i],['mahipalpur',/\bmahi?palpur\b/i],
     ['aerocity',/\baero\s*city\b|\baerocity\b/i],['dwarka',/\bdwarka\b/i],['janakpuri',/\bjanakpuri\b/i],['mayapuri',/\bmayapuri\b/i],
     ['uttam nagar',/\buttam\s*nagar\b/i],['rajouri garden',/\brajouri\s*garden\b/i],['punjabi bagh',/\bpunjabi\s*bagh\b/i],
     ['paschim vihar',/\bpaschim\s*vihar\b/i],['peeragarhi',/\b(?:peer|pir)[ -]?agarhi\b/i],['rohini',/\brohini\b/i],['pitampura',/\bpitam[ -]?pura\b/i],
     ['gt karnal road',/\b(?:gt|g\.t\.)\s*karnal\s*road\b/i],['alipur',/\balipur\b/i],['kapashera',/\bkapas[ -]?hera\b/i],
     ['najafgarh',/\bnajafgarh\b/i],['laxmi nagar',/\blaxmi\s*nagar\b/i],['anand vihar',/\banand\s*vihar\b/i],['mayur vihar',/\bmayur\s*vihar\b/i],
     ['vasant vihar',/\bvasant\s*vihar\b/i],['malviya nagar',/\bmalviya\s*nagar\b/i],['rajiv chowk',/\brajiv\s*chowk\b/i],
     ['sohna road',/\bsohna\s*road\b/i],['udyog vihar',/\budyog\s*vihar\b/i],['manesar',/\bmanesar\b/i],['gurgaon',/\bgurgaon|gurugram\b/i],
     ['faridabad',/\bfaridabad\b/i],['noida',/\bnoida\b/i],['greater noida',/\bgreater\s*noida\b/i],['ghaziabad',/\bghaziabad\b/i],['delhi ncr',/\bdelhi\s*ncr\b|\bncr\b/i]
   ];
   rules.forEach(([label,re])=>{if(re.test(raw))add(label,'notes');});
   // Also preserve any free-form location explicitly written in the lead notes.
   // This is intentionally additive: Venue / Area remains a single field, while
   // every location written in COMMENT/notes becomes an equal matching option.
   for(const source of [l?.requirements,l?.internal_notes,l?.contact_remark]){
     const parsed=smvParseNotes(source);
     if(parsed?.location)add(parsed.location,'notes');
     const labeled=String(source||'').match(/(?:preferred\s+)?(?:venue\s*\/?\s*area|venue\s+area|location|locality|area)\s*[:=-]\s*([^\n]+)/i);
     if(labeled?.[1])add(labeled[1],'notes');
   }
   (raw.match(/\b(?:gurgaon|gurugram|delhi|noida)\s*(?:sec(?:tor)?|phase)[ .-]*\d+[a-z]?\b/gi)||[]).forEach(x=>add(x,'notes'));
   if(!out.length&&city)add(city,'city');
   return out;
 }
 function smvGeoNumber(v){
   if(v===null||v===undefined)return null;
   const raw=String(v).trim();
   if(!raw)return null;
   const n=Number(raw);
   if(!Number.isFinite(n))return null;
   if(Math.abs(n)<0.000001)return null;
   return n;
 }
 function smvMapAddress(url){
   const text=clean(url);if(!text)return'';
   try{
     const parsed=new URL(text);
     const daddr=clean(parsed.searchParams.get('daddr'));
     if(daddr)return daddr;
     const q=clean(parsed.searchParams.get('q'));
     if(q&&!/^-?\d+(?:\.\d+)?\s*,\s*-?\d+(?:\.\d+)?$/.test(q))return q;
   }catch(_){}
   const m=text.match(/[?&]daddr=([^&#]+)/i);
   if(!m)return'';
   try{return decodeURIComponent(m[1].replace(/\+/g,' '));}catch(_){return m[1].replace(/\+/g,' ');}
 }
 function smvMapPoint(url){
   const text=clean(url);if(!text)return null;let m;
   m=text.match(/[?&]q=(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/i);if(m)return{lat:Number(m[1]),lon:Number(m[2]),source:'map-query'};
   const dest=[...text.matchAll(/!1d(-?\d+(?:\.\d+)?)!2d(-?\d+(?:\.\d+)?)/g)];
   if(dest.length){const x=dest[dest.length-1];return{lat:Number(x[2]),lon:Number(x[1]),source:'map-destination'};}
   m=text.match(/!3d(-?\d+(?:\.\d+)?)!4d(-?\d+(?:\.\d+)?)/);if(m)return{lat:Number(m[1]),lon:Number(m[2]),source:'map-place'};
   m=text.match(/\/\@(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/);if(m)return{lat:Number(m[1]),lon:Number(m[2]),source:'map-view'};
   return null;
 }
 function smvLeadPoint(l){const lat=smvGeoNumber(l?.preferred_latitude),lon=smvGeoNumber(l?.preferred_longitude);return lat!==null&&lon!==null?{lat,lon,source:'lead'}:null;}
 function smvVenuePoint(v){const lat=smvGeoNumber(v?.latitude),lon=smvGeoNumber(v?.longitude);if(lat!==null&&lon!==null)return{lat,lon,source:'venue'};return smvMapPoint(v?.google_maps_url);}
 function smvDistanceKm(a,b){if(!a||!b)return null;const r=6371,toRad=d=>d*Math.PI/180,dLat=toRad(b.lat-a.lat),dLon=toRad(b.lon-a.lon),x=Math.sin(dLat/2)**2+Math.cos(toRad(a.lat))*Math.cos(toRad(b.lat))*Math.sin(dLon/2)**2,km=2*r*Math.asin(Math.min(1,Math.sqrt(x)));return Number.isFinite(km)&&km>=0.05?km:null;}
 function smvIsBroadLocation(v){return /^(delhi(?: ncr)?|gurgaon|gurugram|manesar|noida|greater noida|faridabad|ghaziabad)$/i.test(clean(v));}
 function smvGeoQueryForLead(l){
   const area=clean(l?.preferred_area),city=clean(l?.preferred_city||l?.location);
   const inferred=clean(smvLeadSpec(l)?.location);
   if(area&&!smvIsBroadLocation(area))return area;
   if(inferred&&!smvIsBroadLocation(inferred))return inferred;
   if(!city||smvIsBroadLocation(city))return'';
   return city;
 }
 async function smvGeocode(q,context=''){
   const db=typeof getSupabaseClient==='function'?getSupabaseClient():null;if(!db||!q)return null;
   try{const {data,error}=await db.functions.invoke('geocode-location',{body:{q,context}});if(error||!data?.ok)return null;const lat=smvGeoNumber(data.latitude),lon=smvGeoNumber(data.longitude);return lat!==null&&lon!==null?{lat,lon,display_name:clean(data.display_name),provider:clean(data.provider)}:null;}catch(e){console.warn('Geocode unavailable',e);return null;}
 }
 function smvRoadOriginKey(l){const p=smvLeadPoint(l);return p?[p.lat.toFixed(5),p.lon.toFixed(5)].join(','):'';}
 function smvRoadFor(v,l){
   const key=smvRoadOriginKey(l);
   if(!key||v?.__smvRoadOriginKey!==key)return null;
   const km=Number(v?.__smvRoadKm),min=Number(v?.__smvRoadMin);
   return Number.isFinite(km)&&km>=0.05?{km,min:Number.isFinite(min)&&min>=0?min:null,provider:v.__smvRoadProvider||'osrm'}:null;
 }
 let smvRoadBatchKey='';
 async function smvEnsureRoadDistances(l,venues){
   const db=typeof getSupabaseClient==='function'?getSupabaseClient():null,origin=smvLeadPoint(l);
   // Coordinates are the prerequisite. Do not require a separate text-area field:
   // preferred coordinates may already exist from an earlier geocode.
   if(!db||!origin)return false;
   const rows=(venues||[]).map(v=>({v,p:smvVenuePoint(v)})).filter(x=>x.p&&x.v?.id);
   if(!rows.length)return false;
   const originKey=smvRoadOriginKey(l),batchKey=originKey+'|'+rows.map(x=>String(x.v.id)+':'+x.p.lat.toFixed(5)+','+x.p.lon.toFixed(5)).sort().join(';');
   if(batchKey===smvRoadBatchKey&&rows.every(x=>smvRoadFor(x.v,l)))return true;
   smvRoadBatchKey=batchKey;
   const pending=rows.filter(x=>!smvRoadFor(x.v,l));
   let successful=0;
   // The route-distance Edge Function accepts up to 25 destinations per call.
   for(let offset=0;offset<pending.length;offset+=25){
     const chunk=pending.slice(offset,offset+25);
     try{
       const {data,error}=await db.functions.invoke('route-distance',{body:{
         origin:{lat:origin.lat,lon:origin.lon},
         destinations:chunk.map(x=>({id:String(x.v.id),lat:x.p.lat,lon:x.p.lon}))
       }});
       if(error||!data?.ok||!Array.isArray(data.results))continue;
       const byId=new Map(data.results.map(r=>[String(r.id),r]));
       chunk.forEach(({v})=>{
         const r=byId.get(String(v.id)),meters=Number(r?.distance_m);
         // Reject zero/near-zero routes caused by bad or duplicate coordinates.
         if(!r?.ok||!Number.isFinite(meters)||meters<50)return;
         v.__smvRoadOriginKey=originKey;
         v.__smvRoadKm=meters/1000;
         v.__smvRoadMin=Number.isFinite(Number(r.duration_s))?Number(r.duration_s)/60:null;
         v.__smvRoadProvider=r.provider||data.provider||'osrm';
         successful++;
       });
     }catch(e){console.warn('Road distance batch unavailable',e);}
     if(offset+25<pending.length)await new Promise(resolve=>setTimeout(resolve,180));
   }
   return successful>0||rows.some(x=>smvRoadFor(x.v,l));
 }
 const smvGeoVenueAttempted=new Set();let smvGeoLeadBusy=false,smvGeoQueueBusy=false,smvGeoKickAt=0;
 function smvLeadGeoQueries(l){
   const raw=clean(smvGeoQueryForLead(l)), context=clean(l?.preferred_city||l?.location);
   if(!raw)return [];
   const values=[];
   const add=value=>{
     const q=clean(value);
     if(q&&!values.some(x=>x.toLowerCase()===q.toLowerCase()))values.push(q);
   };
   add(raw);
   // Nominatim/Photon can be less reliable when a CRM value is written as
   // "Delhi - Lajpat Nagar". Retry the specific locality without the city
   // prefix, while keeping Delhi as the geocoder context.
   const specific=raw.replace(/^(?:delhi|new\s+delhi|delhi\s+ncr)\s*[-,:]\s*/i,'').trim();
   add(specific);
   if(specific&&context&&!/^delhi|new delhi|delhi ncr$/i.test(context)){
     add(specific+', '+context);
   }else if(specific&&context){
     add(specific+', Delhi');
   }
   return values.slice(0,4);
 }
 async function smvEnsureLeadGeo(l){
   if(!l)return null;
   const existing=smvLeadPoint(l);
   if(existing)return existing;
   if(smvGeoLeadBusy)return null;
   const queries=smvLeadGeoQueries(l);
   if(!queries.length)return null;
   smvGeoLeadBusy=true;
   try{
     const context=clean(l?.preferred_city||l?.location)||'Delhi';
     for(const q of queries){
       const p=await smvGeocode(q,context);
       if(!p)continue;
       l.preferred_latitude=p.lat;
       l.preferred_longitude=p.lon;
       l.preferred_geocoded_at=new Date().toISOString();
       const db=typeof getSupabaseClient==='function'?getSupabaseClient():null;
       if(db&&l.id){
         await db.from('customer_enquiries').update({
           preferred_latitude:p.lat,
           preferred_longitude:p.lon,
           preferred_geocoded_at:l.preferred_geocoded_at
         }).eq('id',l.id);
       }
       return p;
     }
     return null;
   }finally{smvGeoLeadBusy=false;}
 }
 async function smvEnsureVenueGeo(v){
   if(!v)return null;const storedLat=smvGeoNumber(v.latitude),storedLon=smvGeoNumber(v.longitude);if(storedLat!==null&&storedLon!==null)return{lat:storedLat,lon:storedLon,source:'venue'};
   if(smvGeoVenueAttempted.has(String(v.id)))return smvVenuePoint(v);
   smvGeoVenueAttempted.add(String(v.id));let p=smvMapPoint(v.google_maps_url);
   if(!p){
     const mapAddress=smvMapAddress(v.google_maps_url);
     const q=mapAddress||[v.address,v.area,v.city,v.venue_name].filter(Boolean).join(', ');
     if(q)p=await smvGeocode(q,clean(v.city));
   }
   if(!p)return null;v.latitude=p.lat;v.longitude=p.lon;const db=typeof getSupabaseClient==='function'?getSupabaseClient():null;if(db&&v.id)await db.from('venues').update({latitude:p.lat,longitude:p.lon}).eq('id',v.id);return p;
 }
 window.smvGeocodeVenueRecord=smvEnsureVenueGeo;
 let smvVenueGeoBackfillStarted=false;
 async function smvBackfillVenueCoordinates(){
   if(smvVenueGeoBackfillStarted)return;
   const db=typeof getSupabaseClient==='function'?getSupabaseClient():null;
   if(!db)return;
   smvVenueGeoBackfillStarted=true;
   try{
     const {data,error}=await db.from('venues').select('*')
       .eq('venue_status','approved')
       .eq('verification_status','verified')
       .order('venue_name',{ascending:true});
     if(error)throw error;
     const pending=(Array.isArray(data)?data:[]).filter(v=>!smvVenuePoint(v));
     for(const v of pending){
       await smvEnsureVenueGeo(v);
       await new Promise(r=>setTimeout(r,1150));
     }
     if(pending.length){
       smvAssistantVenueCacheAt=0;
       try{
         if(Array.isArray(assignmentVenueRows)&&assignmentVenueRows.length){
           pending.forEach(v=>{
             const row=assignmentVenueRows.find(x=>String(x.id)===String(v.id));
             if(row&&smvVenuePoint(v)){row.latitude=v.latitude;row.longitude=v.longitude;}
           });
         }
       }catch(_){}
     }
   }catch(error){
     console.warn('Venue coordinate background completion skipped',error);
   }
 }
 async function smvEnsureLeadLocationOptionGeo(l){
   if(!l)return;
   const options=Array.isArray(smvLeadSpec(l).locationOptions)?smvLeadSpec(l).locationOptions:[];
   if(!options.length)return;
   if(!l.__smvLocationOptionPoints)l.__smvLocationOptionPoints={};
   const seen=new Set();
   for(const option of options){
     const label=clean(option?.text);if(!label)continue;
     const key=label.toLowerCase().replace(/\s+/g,' ').trim();
     if(seen.has(key)||smvIsBroadLocation(label))continue;seen.add(key);
     if(l.__smvLocationOptionPoints[key])continue;
     const p=await smvGeocode(label,smvRegion(label)||clean(l?.preferred_city||l?.location));
     if(p)l.__smvLocationOptionPoints[key]={lat:p.lat,lon:p.lon,source:'requested-location'};
     await new Promise(r=>setTimeout(r,350));
   }
 }
 async function smvRefreshAssignmentGeo(){
   if(smvGeoQueueBusy)return;const lead=currentAssignmentLead(),venues=Array.isArray(assignmentVenueRows)?assignmentVenueRows:[];if(!lead||!venues.length)return;smvGeoQueueBusy=true;
   try{
     const hint=document.getElementById('smvPreparationStatus');
     if(hint&&!smvLeadPoint(lead)&&smvGeoQueryForLead(lead))hint.textContent='Finding exact Venue / Area location…';
     await smvEnsureLeadGeo(lead);
     await smvEnsureLeadLocationOptionGeo(lead);
     const db=typeof getSupabaseClient==='function'?getSupabaseClient():null;
     for(const v of venues){const storedLat=smvGeoNumber(v.latitude),storedLon=smvGeoNumber(v.longitude);if(storedLat!==null&&storedLon!==null)continue;const p=smvMapPoint(v.google_maps_url);if(p){v.latitude=p.lat;v.longitude=p.lon;if(db&&v.id)db.from('venues').update({latitude:p.lat,longitude:p.lon}).eq('id',v.id).then(()=>{}).catch(()=>{});}}
     /*
       Distance calculation must not be limited to the lead's region.
       Alternative locations from Notes can be in another NCR city, so
       backfill every currently loaded venue that is still missing coords.
       The list is small and smvEnsureVenueGeo persists successful results.
     */
     const pending=venues.filter(v=>!smvVenuePoint(v)).slice(0,25);
     for(const v of pending){const modal=document.getElementById('venueAssignmentModal');if(!modal||modal.hidden)break;await smvEnsureVenueGeo(v);await new Promise(r=>setTimeout(r,1100));}
     if(hint&&smvLeadPoint(lead))hint.textContent='Calculating road distance to venues…';
     const roadReady=await smvEnsureRoadDistances(lead,venues);
     if(hint&&roadReady)hint.textContent='Road-distance matching ready · OpenStreetMap / OSRM';
     smvPreparedKey='';
     try{renderAssignmentVenues();}catch(_){}
   }finally{smvGeoQueueBusy=false;}
 }
 // COMMENT is internal_notes. Explicit office notes take priority over older intake fields.
 function smvParseNotes(value) {
   const t=smvText(value).replace(/[०-९]/g,c=>String(c.charCodeAt(0)-2406)).replace(/[–—]/g,'-').replace(/(\d),(?=\d{3}\b)/g,'$1');
   const out={};
   const clauses=t.split(/[\n;|,.!?]+(?!\d)/).filter(Boolean);
   const negative=s=>/\b(no|without|not|dont|don't|nahi|nahin|nhi)\b|नहीं/.test(s);
   const numberNearInfo=(s,noun)=>{
     const n='(\\d+(?:\\s*(?:-|to|se)\\s*\\d+)?)';
     const gap='(?:\\s*(?:requirements?|required|reqd|req|needed|need|want|around|about|approx|approximately|minimum|min|at least|of|count|chahiye|chaiye|chaheye|hai|hain|h|ka|ki|ke|total|available|hona|hone|should|be|:|=|-))*\\s*';
     let m=s.match(new RegExp('(?:'+noun+')\\b'+gap+n+'\\b','i'))||s.match(new RegExp('\\b'+n+gap+'(?:'+noun+')\\b','i'));
     if(!m)return null;
     const nums=m[1].match(/\d+/g)||[];
     return {value:Math.max(...nums.map(Number)),exact:nums.length===1};
   };
   const numberNear=(s,noun)=>{
     const info=numberNearInfo(s,noun);
     return info?info.value:null;
   };
   for(const s of clauses){
     if(/\brooms?\b/.test(s)){
       const roomNeg=/\b(?:no|without)\s+rooms?\b|\brooms?\s+(?:(?:is|are)\s+)?(?:not\s+(?:required|needed)|(?:nahi|nahin|nhi)(?:\s+chahiye)?)|\b(?:don't|dont|do not)\s+(?:need|want|require)\s+(?:\d+\s+)?rooms?\b/.test(s);
       const n=numberNear(s,'rooms?');
       if(roomNeg||/\brooms?\s*[:=-]?\s*\d+\s+(?:nahi|nahin|nhi|not required)\b/.test(s))out.rooms=0;else if(n!==null)out.rooms=n;
     }
     const guestInfo=numberNearInfo(s,'guests?|pax|people|persons?');if(guestInfo){if(guestInfo.exact||out.guestsExact!==true){out.guests=guestInfo.value;out.guestsExact=guestInfo.exact;}}
     const event=s.match(/\b(anniversary|birthday|engagement|reception|wedding|marriage|corporate|party)\b/);if(event&&!negative(s.slice(Math.max(0,event.index-12),event.index)))out.occasion=event[1];
     for(const [key,noun] of [['parking','parking'],['lawn','outdoor|lawn|open area'],['indoor','indoor|banquet hall']]){
       const re=new RegExp('\\b(?:'+noun+')\\b','g');let m;
       while((m=re.exec(s))){const before=s.slice(Math.max(0,m.index-24),m.index),after=s.slice(m.index+m[0].length,m.index+m[0].length+28);out[key]=!(/\b(?:no|without|not|avoid)\s*$/.test(before)||/^\s+(?:(?:is|are)\s+)?(?:not\s+(?:required|needed)|nahi|nahin|nhi)/.test(after));}
     }
     if(/\bfood\s*(?:preference)?\s*[:=-]?\s*(?:is\s+)?both\b|\bboth\s+(?:food|veg)\b/.test(s)){out.veg=true;out.nonveg=true;}
     const nv=/\bnon[ -]?veg(?:etarian)?\b/.test(s),v=/\bveg(?:etarian)?\b/.test(s.replace(/\bnon[ -]?veg(?:etarian)?\b/g,''));
     if(nv||v){
       const noNV=/\b(?:no|not|without)\s+non[ -]?veg|non[ -]?veg\s+(?:nahi|nahin|nhi|not required)/.test(s);
       const noV=/\b(?:no|not|without)\s+veg|\bveg\s+(?:nahi|nahin|nhi|not required)/.test(s);
       out.nonveg=nv&&!noNV;out.veg=v&&!noV;
       if(noNV&&!v)out.veg=true;
     }
     const type=s.match(/\b(farm\s*house|farmhouse|banquet|hotel|resort|party hall|marriage hall|rooftop|restaurant|lawn)\b/);
     if(type&&!negative(s.slice(Math.max(0,type.index-12),type.index))&&!/^\s+(?:not required|not needed|nahi|nahin|nhi)/.test(s.slice(type.index+type[0].length))){
       const family=smvVenueTypeFamily(type[1]);
       const lawnAsPreference=family==='lawn'&&/\b(?:outdoor|open\s*area|lawn)\b.{0,28}\b(?:prefer|preferred|preference|chahiye|chaiye|needed|need)\b|\b(?:prefer|preferred|preference)\b.{0,28}\b(?:outdoor|lawn|open\s*area)\b/.test(s);
       // Keep lawn/outdoor as a feature preference unless lawn itself is clearly the venue type.
       if(!lawnAsPreference||!out.venueType)out.venueType=family;
     }
     // Do not parse the generic word "Delhi" from "South Delhi" as a separate broad location.
     // Structured Location / Venue Area already carries the city; the note parser should
     // preserve the actual locality/city alternatives explicitly mentioned by the customer.
     const city=s.match(/\b(gurgaon|gurugram|manesar|greater noida|noida|faridabad|ghaziabad)\b/);
     if(city&&!negative(s.slice(Math.max(0,city.index-12),city.index))){const sector=s.match(/\bsec(?:tor)?\s*[.-]?\s*(\d+[a-z]?)\b/);const place=(sector?'sector '+sector[1]+' ':'')+city[1];out.location=out.location?[out.location,place].join(' / '):place;}

     // Delhi NCR venue-belt / locality inference from free-form comments.
     // These terms frequently carry more matching value than a broad city dropdown.
     const areaMatchers=[
       ['chattarpur',/\bchh?att?arpur\b/],
       ['gt karnal road',/\b(?:gt|g\.t\.)\s*karnal\s*road\b/],
       ['kapashera',/\bkapas[ -]?hera\b/],
       ['dwarka',/\bdwarka\b/],
       ['alipur',/\balipur\b/],
       ['peeragarhi',/\b(?:peer|pir)[ -]?agarhi\b/],
       ['rohini',/\brohini\b/],
       ['pitampura',/\bpitam[ -]?pura\b/],
       ['paschim vihar',/\bpaschim\s*vihar\b/],
       ['najafgarh',/\bnajafgarh\b/],
       ['vasant kunj',/\bvasant\s*kunj\b/],
       ['aerocity',/\baero\s*city\b|\baerocity\b/],
       ['mahipalpur',/\bmahi?palpur\b/],
       ['dlf phase 1',/\bdlf\s*(?:phase)?\s*1\b/],
       ['dlf phase 2',/\bdlf\s*(?:phase)?\s*2\b/],
       ['dlf phase 3',/\bdlf\s*(?:phase)?\s*3\b/],
       ['dlf phase 4',/\bdlf\s*(?:phase)?\s*4\b/],
       ['dlf phase 5',/\bdlf\s*(?:phase)?\s*5\b/],
       ['golf course road',/\bgolf\s*course\s*road\b/],
       ['sohna road',/\bsohna\s*road\b/],
       ['udyog vihar',/\budyog\s*vihar\b/]
     ];
     const areaHit=areaMatchers.find(([,re])=>re.test(s));
     if(areaHit){
       const area=areaHit[0];
       const citySuffix=city?' '+city[1]:'';
       const place=(area+citySuffix).trim();
       if(!out.location)out.location=place;
       else if(!smvText(out.location).includes(area))out.location=[out.location,place].join(' / ');
     }
     // Accept explicit free-form location labels entered in Notes / Comment.
   const labeledLocation=s.match(/\b(?:preferred\s+)?(?:venue\s*\/?\s*area|venue\s+area|location|locality|area)\s*[:=-]\s*(.+)$/i);
   if(labeledLocation&&clean(labeledLocation[1])){
     const labelValue=clean(labeledLocation[1]).replace(/[.;]+$/,'');
     if(labelValue&&!smvIsBroadLocation(labelValue)){
       out.location=out.location&&!smvText(out.location).includes(smvText(labelValue))
         ? [out.location,labelValue].join(' / ')
         : (out.location||labelValue);
     }
   }

   // Common Delhi localities should be recognised even when Notes are plain text.
   const commonLocalities=[
     ['south delhi',/\bsouth\s*delhi\b/],
     ['kalka ji',/\bkalka\s*ji\b/],
     ['lajpat nagar',/\blajpat\s*nagar\b/],
     ['greater kailash',/\bgreater\s*kailash\b/],
     ['laxmi nagar',/\blaxmi\s*nagar\b/],
     ['anand vihar',/\banand\s*vihar\b/],
     ['mayur vihar',/\bmayur\s*vihar\b/],
     ['janakpuri',/\bjanakpuri\b/],
     ['saket',/\bsaket\b/],
     ['vasant vihar',/\bvasant\s*vihar\b/],
     ['malviya nagar',/\bmalviya\s*nagar\b/],
     ['punjabi bagh',/\bpunjabi\s*bagh\b/],
     ['rajouri garden',/\brajouri\s*garden\b/]
   ];
   const localityHit=commonLocalities.find(([,re])=>re.test(s));
   if(localityHit&&!smvText(out.location).includes(localityHit[0])){
     const citySuffix=city?' '+city[1]:'';
     const place=(localityHit[0]+citySuffix).trim();
     out.location=out.location?[out.location,place].join(' / '):place;
   }

   const amount=s.match(/(?:budget|per\s*(?:person|plate|head)|pp)\s*(?:is|of|around|approx|:|=|-)?\s*(?:rs\.?|inr|₹)?\s*(\d+(?:\.\d+)?)\s*(lacs?|lakhs?|lac|lakh|k|thousand)?\b/)||s.match(/(?:rs\.?|inr|₹)?\s*(\d+(?:\.\d+)?)\s*(lacs?|lakhs?|k|thousand)?\s*(?:\/\s*|per\s*)(?:person|plate|head|pax)\b/);
     if(amount){const factor=/^la/.test(amount[2]||'')?100000:/^(k|thousand)$/.test(amount[2]||'')?1000:1;const n=Number(amount[1])*factor;if(/per\s*(?:person|plate|head|pax)|\/\s*(?:person|plate|head|pax)|\bpp\b/.test(s))out.budget=n;else out.totalBudget=n;}
   }
   return out;
 }
 function smvLeadSpec(l){
   const inferred=Object.assign({},smvParseNotes(l?.requirements),smvParseNotes(l?.contact_remark),smvParseNotes(l?.internal_notes));
   const food=smvText(l?.food_preference).replace(/_/g,' '),bothFood=/\bboth\b/.test(food),structured={parking:l?.parking_required===true,lawn:l?.outdoor_preferred===true,indoor:l?.indoor_preferred===true,rooms:Number(l?.rooms_required)||0,venueType:smvText(l?.venue_type_preference),food};
   const mealPackage=/\b(lunch|dinner|high tea|kitty party|kids birthday party)\b/.test(food);
   const hasFood=!mealPackage&&(inferred.veg!==undefined||inferred.nonveg!==undefined);
   const preferredArea=smvText(l?.preferred_area);
   const locationOptions=smvLocationOptions(l);
   const savedCity=smvText(l?.preferred_city||l?.location);
   /* Venue / Area is the customer's most specific location requirement.
      A broad legacy city (e.g. Gurgaon) must never override Chattarpur / Sector 67. */
   const savedLocation=preferredArea||savedCity;
   let inferredLocation=smvText(inferred.location);
   const broadLocation=/^(delhi(?: ncr)?|gurgaon|gurugram|manesar|noida|greater noida|faridabad|ghaziabad)$/.test(inferredLocation);
   const inferredSpecific=!!inferredLocation&&!broadLocation;
   // Only inherit a broad city when there is no explicit Venue / Area.
   // Once Venue / Area exists, route/geocode data decides locality proximity.
   if(!preferredArea&&inferredSpecific&&!smvRegion(inferredLocation)&&smvRegion(savedLocation)){
     inferredLocation=(inferredLocation+' '+smvRegion(savedLocation)).trim();
   }
   // An explicit Venue / Area field is the primary geographic requirement.
   // Free-form notes may contain alternative cities/areas, but must never silently
   // override an explicit specific area such as South Delhi.
   const location=(preferredArea&&!smvIsBroadLocation(preferredArea))
     ?preferredArea
     :(inferredLocation&&(inferredSpecific||/\/|\bsector\b/.test(inferredLocation)||smvRegion(inferredLocation)!==smvRegion(savedLocation))
       ?inferredLocation
       :(savedLocation||inferredLocation||''));
   const structuredGuests=Number(l?.guests)||0;
   const finalGuests=structuredGuests>0?(inferred.guestsExact===true?Number(inferred.guests)||structuredGuests:structuredGuests):(Number(inferred.guests)||0);
   return {mealPackage,locationOptions,location,occasion:inferred.occasion||clean(l?.occasion),guests:finalGuests,budget:inferred.budget??(Number(l?.budget_per_person)||0),totalBudget:inferred.totalBudget||0,rooms:inferred.rooms??structured.rooms,parking:inferred.parking??structured.parking,lawn:inferred.lawn??structured.lawn,indoor:inferred.indoor??structured.indoor,venueType:inferred.venueType||structured.venueType,veg:hasFood?!!inferred.veg:bothFood||/\bveg(?:etarian)?\b/.test(food.replace(/non[ -]?veg(?:etarian)?/g,'')),nonveg:hasFood?!!inferred.nonveg:bothFood||/non[ -]?veg(?:etarian)?/.test(food),notes:notes(l),inferred,structured};
 }
 function smvRequirementConflicts(l){const s=smvLeadSpec(l),n=s.notes||'',out=[];const structuredRooms=Number(l?.rooms_required)||0;if(structuredRooms&&s.inferred.rooms!==undefined&&structuredRooms!==s.inferred.rooms)out.push('Rooms: saved '+structuredRooms+', notes mention '+s.inferred.rooms+' (using notes)');const structuredType=smvText(l?.venue_type_preference);if(structuredType&&s.inferred.venueType&&structuredType!==s.inferred.venueType&&!structuredType.includes(s.inferred.venueType)&&!s.inferred.venueType.includes(structuredType))out.push('Venue type: saved '+l.venue_type_preference+', notes suggest '+s.inferred.venueType);const food=smvText(l?.food_preference);if(food&&s.inferred.nonveg===true&&food==='veg')out.push('Food: saved Veg, notes mention Non-Veg (using notes)');if(s.inferred.guests&&Number(l?.guests)&&s.inferred.guests!==Number(l.guests))out.push('Guests: using '+s.inferred.guests+' from notes');if(s.inferred.location&&smvRegion(l?.location)&&smvRegion(s.inferred.location)!==smvRegion(l?.location))out.push('Location: using '+s.inferred.location+' from notes');if(l?.outdoor_preferred===true&&/\b(indoor only|only indoor)\b/.test(n))out.push('Outdoor preference conflicts with notes');if(l?.indoor_preferred===true&&/\b(outdoor only|only outdoor|lawn only|only lawn)\b/.test(n))out.push('Indoor preference conflicts with notes');return out;}
 function smvLocationMatch(location, venueLocation){
   const normalize=v=>smvText(v).replace(/_/g,' ').replace(/pritampura/g,'pitampura').replace(/gurugram/g,'gurgaon').replace(/\bkapas[ -]*hera\b/g,'kapashera').replace(/\bsec(?:tor)?[ .-]*/g,'sector ').replace(/\s+/g,' ').trim();
   const actual=normalize(venueLocation),actualTokens=new Set(actual.split(/[^a-z0-9]+/));
   return normalize(location).split(/\s*(?:,|\/|\bor\b|\band\b|&)\s*/).filter(Boolean).some(option=>{
     const region=smvRegion(option),venueRegion=smvRegion(actual);
     if(region&&venueRegion&&region!=='delhi ncr'&&region!==venueRegion)return false;
     const words=option.split(/[^a-z0-9]+/).filter(w=>w&&!['delhi','ncr','new','gurgaon','noida','greater','faridabad','ghaziabad','near','road','sector','extension','ext','phase'].includes(w));
     return words.length?words.every(w=>actualTokens.has(w)):!!region&&(region==='delhi ncr'||region===venueRegion);
   });
 }
 function smvProfileEvidence(v,l,spec){
   const details=v?.public_profile_details||{},spaces=Array.isArray(details.spaces)?details.spaces.filter(x=>x&&typeof x==='object'&&clean(x.kind)):[],
   outdoor=/outdoor|terrace|rooftop|lawn|garden|poolside|courtyard|open area/i,indoor=/indoor|ballroom|boardroom|conference room|restaurant|lounge/i;
   const roof=/rooftop|roof top|terrace/.test(smvText(spec.venueType));
   const requested=roof?'Terrace / rooftop':spec.lawn&&!spec.indoor?'Outdoor space':spec.indoor&&!spec.lawn?'Indoor space':'';
   const compatible=spaces.filter(x=>roof?/terrace|rooftop/i.test(x.kind):requested==='Outdoor space'?outdoor.test(x.kind):requested==='Indoor space'?indoor.test(x.kind):true);
   const capacities=compatible.map(x=>Math.max(Number(x.seated)||0,Number(x.floating)||0)).filter(n=>n>0);
   const capacity=capacities.length?Math.max(...capacities):0;
   const fitSpaces=compatible.filter(x=>!spec.guests||Math.max(Number(x.seated)||0,Number(x.floating)||0)>=spec.guests);
   const food=smvText(l?.food_preference).replace(/[_-]/g,' '),meal=/\blunch\b/.test(food)?'lunch':/\bdinner\b/.test(food)?'dinner':'';
   const keys=meal?[...(spec.veg?[meal+'Veg']:[]),...(spec.nonveg?[meal+'NonVeg']:[])]:[];
   const prices=keys.map(k=>details[k]==null||clean(details[k])===''?0:Number(details[k]));
   const packagePrice=keys.length&&prices.every(n=>Number.isFinite(n)&&n>0)?Math.max(...prices):0;
   return {requested,spaces,compatible,capacity,fitSpaces,allCompatibleCapacityKnown:compatible.length>0&&capacities.length===compatible.length,packagePrice,keys};
 }
 function smartMatch(v,l){const spec=smvLeadSpec(l),profile=smvProfileEvidence(v,l,spec),blob=smvText([v.area,v.city,v.address,v.venue_type,v.food_options,v.facilities,v.description].filter(Boolean).join(" ")),foodSupport=smvVenueFoodSupport(v,blob);
 let score=0,max=0,reasons=[],warnings=[],hardFail=false,knownWeight=0,relevantWeight=0,criteria=0;
 const test=(pts,required,knownData,ok,label,hard=false)=>{if(!required)return;criteria++;relevantWeight+=pts;if(!knownData){warnings.push(label+" unknown");return;}knownWeight+=pts;max+=pts;if(ok){score+=pts;reasons.push(label);}else{warnings.push(label+" mismatch");if(hard)hardFail=true;}};
 const locationOptions=Array.isArray(spec.locationOptions)&&spec.locationOptions.length?spec.locationOptions:[{text:spec.location||'',source:'primary'}];
 const primaryOption=locationOptions.find(x=>x.source==='primary')||locationOptions[0];
 const primaryLocation=clean(primaryOption?.text);
 const leadRegion=smvRegion(primaryLocation)||smvRegion(l?.preferred_area)||smvRegion(l?.preferred_city)||smvRegion(l?.location);
 const venueLocation=smvText([v.venue_name,v.city,v.area,v.address].filter(Boolean).join(" "));
 const venueRegion=smvRegion(v.city)||smvRegion(venueLocation);
 const optionRegions=locationOptions.map(x=>smvRegion(x.text)).filter(Boolean);
 const sameRegion=!!venueRegion&&(leadRegion===venueRegion||optionRegions.includes(venueRegion));
 const venueLocationTokens=new Set(smvLocationTokens(venueLocation));
 const explicitArea=!!clean(l?.preferred_area)&&!smvIsBroadLocation(clean(l?.preferred_area));
 const specificArea=explicitArea||locationOptions.some(o=>smvLocationTokens(o.text).length>0);
 // A city suffix (or repeated city in the notes) cannot substitute for a requested locality.
 const matchedLocationOption=locationOptions.find(o=>{
   const region=smvRegion(o.text)||leadRegion;
   if(region&&region!=='delhi ncr'&&venueRegion&&region!==venueRegion)return false;
   if(specificArea&&smvIsBroadLocation(o.text)&&(region===leadRegion||region==='delhi ncr'))return false;
   return smvLocationMatch(o.text,venueLocation);
 });
 const locationMatch=!!matchedLocationOption;
 const areaMatch=locationMatch&&smvLocationTokens(matchedLocationOption.text).length>0;
 const venueNameMatch=locationMatch&&!!clean(l?.preferred_area)&&smvText(v.venue_name).replace(/[^a-z0-9]+/g,' ').trim()===smvText(l.preferred_area).replace(/[^a-z0-9]+/g,' ').trim();
 const leadPoint=smvLeadPoint(l),venuePoint=smvVenuePoint(v),road=smvRoadFor(v,l),directKm=smvDistanceKm(leadPoint,venuePoint);
 const optionPoints=Object.entries(l?.__smvLocationOptionPoints||{}).map(([key,p])=>({key,...p})).filter(x=>x&&Number.isFinite(Number(x.lat))&&Number.isFinite(Number(x.lon)));
 const optionDistances=venuePoint?optionPoints.map(p=>({key:p.key,km:smvDistanceKm(p,venuePoint)})).filter(x=>x.km!==null):[];
 const nearestOption=optionDistances.length?optionDistances.reduce((a,b)=>a.km<=b.km?a:b):null;
 const nearestOptionKm=nearestOption?.km??directKm;
 const exactLocationPriority=locationMatch?3:(nearestOptionKm!==null&&nearestOptionKm<=15?2:(nearestOptionKm!==null&&nearestOptionKm<=25?1:0));
 const primaryDistanceKm=road?.km??directKm;
 const useRoadDistance=road&&primaryDistanceKm!==null;
 let distanceKm=null,distanceMode='unknown';
 if(useRoadDistance){distanceKm=primaryDistanceKm;distanceMode='road';}
 else if(primaryDistanceKm!==null){distanceKm=primaryDistanceKm;distanceMode='straight';}
 else if(nearestOptionKm!==null){distanceKm=nearestOptionKm;distanceMode='straight';}

 /*
   Every location supplied by the customer is an independent geographic requirement:
   Venue/Area, plus each location mentioned in notes/comments. A venue can satisfy
   the location requirement by being in the named place OR by being reasonably near
   any one of those named places. The nearest requested location drives the location
   label/bonus; other requirements still decide the final ranking.
 */
 const nearby15=nearestOptionKm!==null&&nearestOptionKm<=15;
 const regionMismatch=!!leadRegion&&!!venueRegion&&leadRegion!=="delhi ncr"&&venueRegion!==leadRegion;
 const nearby25=nearestOptionKm!==null&&nearestOptionKm<=25;
 const nearby35=nearestOptionKm!==null&&nearestOptionKm<=35;
 const geographicMatch=locationMatch||nearby25;
 const optionLabel=nearestOption?.key?smvPretty(nearestOption.key):'requested location';
 const nearbyLabel=nearby15?'Nearby area':nearby25?'Nearby NCR':'Regional alternative';
 let locationOk=locationMatch||nearby25;
 let crossRegion=regionMismatch&&!sameRegion&&!locationMatch&&!nearby25;
 if(crossRegion&&nearby35){crossRegion=false;locationOk=true;}
 if(locationOptions.length){
   criteria++;
   relevantWeight+=25;
   if(!venueLocation){
     warnings.push("Location unknown");
   }else{
     knownWeight+=25;
     max+=25;
     if(locationMatch){
       score+=25;
       reasons.push(matchedLocationOption?.source==='notes'?"Notes location":"Venue/Area");
     }else if(nearby15){
       score+=21;
       reasons.push("Nearby area · "+optionLabel);
     }else if(nearby25){
       score+=17;
       reasons.push("Nearby NCR · "+optionLabel);
     }else if(nearby35){
       score+=12;
       reasons.push("Regional alternative · "+optionLabel);
     }else{
       warnings.push("Location mismatch");
       if(crossRegion)hardFail=true;
     }
   }
 }
 if(venueNameMatch){score+=12;max+=12;reasons.push("Requested venue");}
 else if(specificArea&&areaMatch){score+=8;max+=8;reasons.push(matchedLocationOption?.source==='notes'?"Notes area":"Exact area");}

const capMin=Number(v.capacity_min)||0,capMax=profile.requested&&profile.allCompatibleCapacityKnown?profile.capacity:Number(v.capacity_max)||profile.capacity||0,hasCapacity=capMax>0,capacityOk=hasCapacity&&(!capMin||spec.guests>=capMin)&&spec.guests<=capMax;test(20,!!spec.guests,hasCapacity,capacityOk,"Capacity",true);if(profile.requested&&profile.spaces.length){if(profile.fitSpaces.length)reasons.push("Space: "+(clean(profile.fitSpaces[0].name)||profile.fitSpaces[0].kind));else if(profile.compatible.length)warnings.push("Requested space capacity "+(profile.allCompatibleCapacityKnown?"mismatch":"unknown"));else warnings.push("Requested "+profile.requested+" not confirmed (unknown)");if(!profile.fitSpaces.length&&profile.allCompatibleCapacityKnown)hardFail=true;}else if(profile.requested==="Terrace / rooftop"){warnings.push("Terrace / rooftop unknown");}if(spec.guests&&capMin>0&&spec.guests<capMin&&!hasCapacity){hardFail=true;warnings.push('Capacity below listed minimum');}const wanted=spec.venueType,actual=smvText(v.venue_type),wantedType=smvVenueTypeFamily(wanted),actualType=smvVenueTypeFamily(actual),typeMatch=!!wantedType&&!!actualType&&(wantedType===actualType||wanted.includes(actual)||actual.includes(wanted));test(10,!!wanted,!!actual,typeMatch,"Venue type");const effectiveBudget=spec.budget>0?spec.budget:(spec.totalBudget>0&&spec.guests>0?spec.totalBudget/spec.guests:0);
const pmin=profile.packagePrice||Number(v.price_min_per_person)||Number(v.budget_min)||0;
if(effectiveBudget>0){criteria++;relevantWeight+=15;if(!pmin)warnings.push("Price unknown");else{knownWeight+=15;max+=15;if(pmin<=effectiveBudget){score+=15;reasons.push(spec.budget>0?"Budget":"Budget ≈ total budget ÷ guests");}else{const over=Math.round((pmin-effectiveBudget)/Math.max(effectiveBudget,1)*100);if(pmin<=effectiveBudget*1.15+1e-8){score+=9;warnings.push("Budget slightly higher ("+over+"%)");}else{warnings.push("Budget exceeds by "+over+"%");hardFail=true;}}}}const hasRoomData=(v.room_count!==null&&v.room_count!==undefined&&String(v.room_count).trim()!==''&&Number.isFinite(Number(v.room_count)))||v.rooms_available===false;test(10,!!spec.rooms,hasRoomData,v.rooms_available!==false&&Number(v.room_count)>=spec.rooms,"Rooms",true);test(6,!!spec.parking,v.parking_available!==null&&v.parking_available!==undefined,v.parking_available===true,"Parking");const explicitFood=!!smvText(l?.food_preference)||spec.inferred.veg!==undefined||spec.inferred.nonveg!==undefined;test(5,!!spec.veg,v.food_veg!==null&&v.food_veg!==undefined||foodSupport.veg,foodSupport.veg,"Veg food",explicitFood,true);test(5,!!spec.nonveg,v.food_non_veg!==null&&v.food_non_veg!==undefined||foodSupport.nonveg,foodSupport.nonveg,"Non-veg food",explicitFood,true);test(4,!!spec.lawn,v.outdoor_available!==null&&v.outdoor_available!==undefined||/(lawn|outdoor|farmhouse|farm house|open area)/.test(blob),v.outdoor_available===true||(v.outdoor_available==null&&/(lawn|outdoor|farmhouse|farm house|open area)/.test(blob)),"Outdoor/Lawn");test(4,!!spec.indoor,v.indoor_available!==null&&v.indoor_available!==undefined||/(indoor|banquet|hall|ballroom)/.test(blob),v.indoor_available===true||(v.indoor_available==null&&/(indoor|banquet|hall|ballroom)/.test(blob)),"Indoor");const supported=(Array.isArray(v.event_types)?v.event_types:clean(v.event_types).split(/[,;|]/)).map(smvEventFamily).filter(Boolean),event=smvEventFamily(spec.occasion);if(event&&event!=='other'){const known=supported.length>0;test(8,true,known,supported.includes(event)||supported.includes('all')||supported.includes('all occasions'),"Event type",true);}if(spec.mealPackage&&!profile.packagePrice)warnings.push('Meal package price unknown; confirm with venue');else if(profile.packagePrice)reasons.push('Meal package ₹'+profile.packagePrice+'/person');const dataConfidence=relevantWeight?Math.round(knownWeight/relevantWeight*100):0,rawScore=max?Math.round(score/max*100):0;let scorePct=hardFail?0:Math.round(rawScore*(dataConfidence/100));if(!hardFail&&specificArea&&!areaMatch&&distanceKm===null&&sameRegion)scorePct=Math.min(scorePct,69);const brief=smvCompleteness(l),criticalMissing=smvCriticalMissing(l,spec);if(criticalMissing.length&&!hardFail){scorePct=Math.min(scorePct,69);warnings.push('Customer brief incomplete: '+criticalMissing.join(', '));}const insufficient=criteria<2||relevantWeight===0;return{score:insufficient?0:scorePct,rawScore,dataConfidence,briefCompleteness:brief.percent,criticalMissing,criteria,insufficient,hardFail,reasons,warnings:[...new Set(warnings)],spec,areaMatch,specificArea,locationMatch,sameRegion,regionMismatch,locationPriority:exactLocationPriority,distanceKm,distanceMode,distanceOrigin:primaryDistanceKm!==null?(clean(smvGeoQueryForLead(l))||'saved customer location'):(nearestOption?.key||''),roadMinutes:distanceMode==='road'?(road?.min??null):null,matchedSpace:profile.fitSpaces[0]||null,effectiveCapacity:capMax,packagePrice:profile.packagePrice};}
 function smvCompareMatches(a,b){const ad=a.m.distanceKm,bd=b.m.distanceKm;return Number(a.m.hardFail)-Number(b.m.hardFail)||Number(b.m.locationPriority||0)-Number(a.m.locationPriority||0)||b.m.score-a.m.score||((ad===null)-(bd===null))||((ad??9999)-(bd??9999))||(a.m.spec.rooms ? Number(b.m.reasons.includes("Rooms"))-Number(a.m.reasons.includes("Rooms")) : 0)||clean(a.v.venue_name).localeCompare(clean(b.v.venue_name));}
 // One definition of a reliable match is shared by the assistant and assignment view.
 function smvCriticalMissing(l,s=smvLeadSpec(l)){const missing=[];if(!clean(s.location))missing.push('Location');if(!(s.guests>0))missing.push('Guests');if(!clean(l?.event_date)||!Number.isFinite(Date.parse(l.event_date)))missing.push('Event date');if(!clean(s.occasion)||['other','unknown','not provided'].includes(smvEventFamily(s.occasion)))missing.push('Event type');if(!(s.budget>0||s.totalBudget>0))missing.push('Budget');if(!(s.veg||s.nonveg))missing.push('Food');return missing;}
 function smvMatchTier(m) {
   if(m.hardFail)return 'excluded';
   if(m.insufficient)return 'requirements';
   if(m.dataConfidence<45)return 'incomplete';
   if(m.criticalMissing?.length)return m.score>=50?'possible':'requirements';
   // A different city/region can be shown as a nearby NCR alternative,
   // but it must never appear as a "Best Match" for a city-specific lead.
   if(m.regionMismatch&&!m.locationMatch&&!m.sameRegion)return m.distanceKm!==null&&m.distanceKm<=35?'possible':'low';
   if(m.score>=72&&m.dataConfidence>=65&&!m.warnings.some(w=>/mismatch|exceeds|unknown|slightly higher/i.test(w)))return 'strong';
   return m.score>=50?'possible':'low';
 }
 function smvShortlist(lead,venues,assigned) {
   if(!lead||lead.call_outcome==='Wrong Number'||String(lead.event_date||'').slice(0,10)<new Date(Date.now()+19800000).toISOString().slice(0,10)||['booked','converted','closed','lost','cancelled','not interested'].includes(norm(lead.status).replace(/[-_]+/g,' ')))return [];
   const spec=smvLeadSpec(lead);if(smvCriticalMissing(lead,spec).length)return [];
   const remaining=Math.max(0,2-assigned.size);if(!remaining)return[];
   const isTestLikeVenue=v=>/\btest\b|\bdummy\b|\bsample\b/i.test(smvText(v?.venue_name));
   const rows=venues.filter(v=>v.venue_status==='approved'&&v.verification_status==='verified'&&!['paused','cancelled'].includes(norm(v.plan_status))&&!assigned.has(String(v.id))&&!isTestLikeVenue(v))
     .map(v=>({v,m:smartMatch(v,lead)}))
     .filter(x=>!x.m.hardFail&&!x.m.warnings.some(w=>/budget exceeds|Event type unknown/i.test(w)))
     .filter(x=>!spec.rooms||!x.m.warnings.some(w=>/^Rooms unknown/i.test(w)))
     .filter(x=>x.m.reasons.includes('Capacity'))
     .filter(x=>!spec.veg||smvVenueFoodSupport(x.v,'').veg)
     .filter(x=>!spec.nonveg||smvVenueFoodSupport(x.v,'').nonveg)
     .filter(x=>!(spec.budget>0||spec.totalBudget>0)||Number(x.m.packagePrice||x.v.price_min_per_person||x.v.budget_min)>0)
     .filter(x=>x.m.locationMatch&&!x.m.regionMismatch)
     .sort(smvCompareMatches);
   const reliable=rows.filter(x=>smvMatchTier(x.m)==='strong'&&!x.m.warnings.some(w=>/\b(?:Parking|Outdoor\/Lawn|Indoor|Venue type) (?:unknown|mismatch)\b/i.test(w)));
   /*
      Automatic assignment must never silently choose a Low/Incomplete match.
      When nothing reaches the reliable threshold, leave selection empty and
      let staff review All Venues manually.
   */
   return reliable.slice(0,remaining).map(x=>String(x.v.id));
 }
 let smvPreparedKey='';
 function smvPrepareAssignment(){
   const lead=currentAssignmentLead();if(!lead)return;
   const venues=Array.isArray(assignmentVenueRows)?assignmentVenueRows:[];
   const assigned=assignedVenueSet();
   const key=JSON.stringify([lead.id,smvLeadSpec(lead),venues,[...assigned].sort()]);
   if(key===smvPreparedKey)return;
   smvPreparedKey=key;
   if(!smvSelectionTouched){
     selectedNow.clear();
     const shortlist=smvShortlist(lead,venues,assigned);
     shortlist.forEach(id=>selectedNow.add(id));
     const includesPossible=shortlist.some(id=>{const venue=venues.find(v=>String(v.id)===String(id));return venue&&smvMatchTier(smartMatch(venue,lead))==='possible';});
     if(includesPossible){
       const controls=document.getElementById('smvMatchTierControls');
       if(controls){controls.dataset.tier='all';controls.querySelectorAll('[data-tier]').forEach(button=>button.classList.toggle('active',button.dataset.tier==='all'));}
     }
   }
   document.getElementById('smvPreparationStatus')?.remove();
 }
 function smvPhone(v){
   let number=clean(
     v?.whatsapp_number ||
     v?.whatsapp ||
     v?.contact_mobile ||
     v?.mobile ||
     v?.phone
   ).replace(/\D/g,'');
   if(number.startsWith('00'))number=number.slice(2);
   if(number.length===11&&number.startsWith('0'))number=number.slice(1);
   if(number.length===10)number='91'+number;
   return /^[1-9]\d{7,14}$/.test(number)?number:'';
 }
 function smvWhatsAppUrl(v,messageText){
   const number=smvPhone(v);if(!number)return '';
   return 'https://wa.me/'+number+'?text='+encodeURIComponent(messageText||'');
 }
 function smvOpenWhatsApp(v,messageText){
   const url=smvWhatsAppUrl(v,messageText);if(!url)return false;
   const opened=window.open(url,'_blank');
   if(opened){try{opened.opener=null;}catch(_){}return true;}
   window.location.href=url;
   return true;
 }
 function smvRequirementChecklist(l){
   const s=smvLeadSpec(l),i=s.inferred;
   const broadLocation=/^(delhi(?: ncr)?|gurgaon|gurugram|manesar|noida|greater noida|faridabad|ghaziabad)$/.test(smvText(s.location));
   const items=[
     {label:'Location',ready:!!s.location,question:'Which city and area do you prefer?'}
   ];
   if(s.location&&!smvText(l?.preferred_area)&&broadLocation){
     items.push({label:'Preferred area',ready:false,question:'Which area is preferred, or is the whole city acceptable?'});
   }
   items.push(
     {label:'Guest count',ready:s.guests>0,question:'How many guests are expected?'},
     {label:'Event date',ready:!!clean(l?.event_date),question:'What is the event date?'},
     {label:'Event type',ready:!!s.occasion&&smvEventFamily(s.occasion)!=='other',question:'What type of event is planned?'},
     {label:'Budget',ready:s.budget>0||s.totalBudget>0,question:'What is the per-person or total event budget?'},
     {label:'Food preference',ready:!!(s.veg||s.nonveg),question:'Is the food preference veg, non-veg or both?'},
     {label:'Rooms',ready:i.rooms!==undefined||(l?.rooms_required!==null&&l?.rooms_required!==undefined),question:'Are rooms required? If yes, how many?'}
   );
   return items;
 }
 function smvQuestions(l){
   return smvRequirementChecklist(l).filter(item=>!item.ready).map(item=>item.question);
 }
 function smvEventFamily(v){return smvText(v).replace(/[_-]/g,' ').replace(/\bevents?\b/g,'').replace(/\s+/g,' ').trim();}
 function smvReadiness(v,l){
   const s=smvLeadSpec(l),labels=[clean(l.event_date)?'Date availability: confirm with venue':'Event date: needed'];
   labels.push(s.totalBudget?'Total package quote: pending':s.budget?'Final quote: pending':'Customer budget: needed');
   if(!clean(v.event_types)||Array.isArray(v.event_types)&&!v.event_types.length)labels.push('Event support: confirm with venue');
   return labels;
 }
 let smvQueueKey='',smvQueueLoading=false,smvQueueRows=[];
 async function refreshPreparationQueue(){
   let host=document.getElementById('smvPreparationQueue');
   if(!host){const anchor=document.getElementById('leadWorkViews');if(!anchor)return;host=document.createElement('details');host.id='smvPreparationQueue';host.className='smv-preparation-queue';host.innerHTML='<summary>Automatic preparation</summary><div class="smv-preparation-body"></div>';anchor.insertAdjacentElement('afterend',host);host.addEventListener('toggle',()=>{if(host.open){smvQueueKey='';refreshPreparationQueue();}});host.addEventListener('click',e=>{const filter=e.target.closest('[data-preparation-filter]');if(filter){host.dataset.filter=filter.dataset.preparationFilter;smvQueueKey='';refreshPreparationQueue();return;}const b=e.target.closest('[data-preparation-lead]');if(!b)return;const id=b.dataset.preparationLead;if(b.dataset.prepareAction==='matches')openVenueAssignmentModal(id);else openLeadModal(id);});}
   if(smvQueueLoading||document.hidden||!host.open)return;
   const active=leads().filter(l=>!['booked','closed','lost','not-interested'].includes(norm(l.status)));

   smvQueueLoading=true;
   try{const venues=await ensureAssistantVenues();const key=JSON.stringify([active,assignments(),venues]);if(key===smvQueueKey)return;
     smvQueueRows=active.map(l=>{const assigned=new Set(assignments().filter(a=>String(a.enquiry_id)===String(l.id)&&norm(a.assignment_status)!=='cancelled').map(a=>String(a.venue_id)));return {l,q:smvQuestions(l),shortlist:smvShortlist(l,venues,assigned)};});
     const missing=smvQueueRows.filter(r=>r.q.length),ready=smvQueueRows.filter(r=>r.shortlist.length);
     host.querySelector('summary').textContent='Automatic preparation · '+missing.length+' need details · '+ready.length+' have venue suggestions';
     host.querySelector('div').innerHTML='<p>Updates while CRM is open. Suggestions still need your review and final Assign click.</p><p>'+venues.filter(v=>!clean(v.event_types)||Array.isArray(v.event_types)&&!v.event_types.length).length+' approved venues need supported event types entered in Venue Management before automatic shortlisting. Manual review remains available.</p><div class="smv-preparation-filters"><button type="button" data-preparation-filter="all">All active</button><button type="button" data-preparation-filter="details">Needs details</button><button type="button" data-preparation-filter="ready">Venue suggestions</button></div><p>'+escapeHTML(({all:'All active enquiries',details:'Enquiries needing details',ready:'Enquiries with new strong suggestions'})[host.dataset.filter||'all'])+'</p>'+smvQueueRows.filter(r=>host.dataset.filter==='details'?r.q.length:host.dataset.filter==='ready'?r.shortlist.length:true).map(({l,q,shortlist})=>'<div class="smv-preparation-row"><strong>'+escapeHTML(l.customer_name||'Unnamed enquiry')+'</strong><span>'+escapeHTML(q.length?q.join(' • '):'Core details captured')+'</span><span>'+shortlist.length+' new strong suggestions</span><button type="button" data-preparation-lead="'+escapeHTML(l.id)+'">Review details</button><button type="button" data-preparation-lead="'+escapeHTML(l.id)+'" data-prepare-action="matches">Review venues</button></div>').join('');
     smvQueueKey=key;
   }catch(e){host.querySelector('summary').textContent='Automatic preparation unavailable · retrying';}finally{smvQueueLoading=false;}
 }
 function smvCompleteness(l){
   const items=smvRequirementChecklist(l),missing=items.filter(item=>!item.ready);
   const completed=items.length-missing.length;
   return {
     percent:items.length?Math.round(completed/items.length*100):100,
     missing:missing.map(item=>item.label),
     completed,
     total:items.length
   };
 }
 function smvVenueFoodSupport(v,blob){
   const text=smvText([v?.food_options,v?.facilities,v?.description,blob].filter(Boolean).join(' '));
   const nonveg=/\bnon[ -]?veg(?:etarian)?\b/.test(text)&&!/\b(?:no|without)\s+non[ -]?veg|non[ -]?veg\s+(?:not|nahi|nhi)/.test(text);
   const veg=/\bveg(?:etarian)?\b/.test(text.replace(/\bnon[ -]?veg(?:etarian)?\b/g,''));
   return {veg:typeof v?.food_veg==='boolean'?v.food_veg:veg,nonveg:typeof v?.food_non_veg==='boolean'?v.food_non_veg:nonveg};
 }
 let smvAssistantRefreshKey='',smvAssistantRefreshAt=0,smvAssistantRequest=0;
 async function refreshVenueAssistant(){
   const body=document.getElementById('smvAssistantBody'),quality=document.getElementById('smvAssistantQuality');
   if(!body)return;
   const lead=(()=>{try{return currentLead}catch(_){return null}})();
   if(!lead){smvAssistantRequest++;smvAssistantRefreshKey='';if(quality)quality.textContent='';body.innerHTML='<span class="smv-summary-empty">Open a customer enquiry to see recommendations.</span>';return;}
   if(document.getElementById('leadModal')?.hidden||document.hidden)return;
   const spec=smvLeadSpec(lead),key=JSON.stringify([lead.id,spec]);
   if(key===smvAssistantRefreshKey&&Date.now()-smvAssistantRefreshAt<30000)return;
   smvAssistantRefreshKey=key;smvAssistantRefreshAt=Date.now();const request=++smvAssistantRequest;
   const questions=smvQuestions(lead),complete=smvCompleteness(lead),conflicts=smvRequirementConflicts(lead),detected=[];
   for(const [k,label] of [['location','Location'],['occasion','Event'],['venueType','Venue type']]){
     if(spec.inferred[k]!==undefined)detected.push(label+': '+smvPretty(spec.inferred[k]));
   }
   if(spec.inferred.guests!==undefined)detected.push('Guests: '+spec.inferred.guests);
   if(spec.inferred.rooms!==undefined)detected.push('Rooms: '+spec.inferred.rooms);
   if(spec.inferred.veg!==undefined||spec.inferred.nonveg!==undefined)detected.push('Food: '+(food(lead)||'Needs clarification'));
   for(const [k,label] of [['parking','Parking'],['lawn','Outdoor / lawn'],['indoor','Indoor']]){
     if(spec.inferred[k]!==undefined)detected.push(label+': '+(spec.inferred[k]?'Required':'Not required'));
   }
   if(spec.inferred.budget!==undefined)detected.push('Budget: ₹'+spec.inferred.budget+'/person');
   if(spec.inferred.totalBudget!==undefined)detected.push('Total budget: ₹'+spec.inferred.totalBudget);
   const missingText=complete.missing.length
     ?'Still needed: '+complete.missing.join(', ')
     :'Core requirements complete — ready for reliable matching';
   if(quality)quality.innerHTML=
     '<div class="smv-match-quality">'+
       '<div class="smv-match-quality-copy"><b>Enquiry completeness '+complete.percent+'%</b><span>'+escapeHTML(missingText)+'</span></div>'+
       '<div class="smv-match-progress" role="progressbar" aria-label="Enquiry completeness" aria-valuemin="0" aria-valuemax="100" aria-valuenow="'+complete.percent+'"><i style="width:'+complete.percent+'%"></i></div>'+
     '</div>'+
     (detected.length?'<div class="smv-inferred-note"><b>Detected from customer notes</b><span>'+escapeHTML(detected.join(' · '))+'</span></div>':'')+
     (questions.length?'<details class="smv-questions"><summary>Details still needed ('+questions.length+')</summary><ul>'+questions.map(q=>'<li>'+escapeHTML(q)+'</li>').join('')+'</ul></details>':'')+
     (conflicts.length?'<div class="smv-conflict-note"><b>Notes differ from saved fields</b><span>'+escapeHTML('Matching uses the note details: '+conflicts.join(' · '))+'</span></div>':'');
   const venues=await ensureAssistantVenues();
   let current=null;try{current=currentLead}catch(_){}
   if(request!==smvAssistantRequest||String(current?.id)!==String(lead.id))return;
   const ranked=venues.map(v=>({v,m:smartMatch(v,lead)})).sort(smvCompareMatches);
   const top=ranked.filter(x=>['strong','possible'].includes(smvMatchTier(x.m))).slice(0,3);
   const excluded=ranked.filter(x=>x.m.hardFail).length;
   body.innerHTML=top.length?top.map(({v,m})=>'<div class="smv-assistant-row"><div><strong>'+escapeHTML(v.venue_name||'Venue')+'</strong><span>'+escapeHTML([v.area,v.city].filter(Boolean).join(', '))+'</span></div><b>'+m.score+'% · '+(smvMatchTier(m)==='strong'?'Strong':'Possible')+'</b></div>').join('')+'<div class="smv-assistant-foot">'+top.length+' matches · '+excluded+' excluded. Assignment requires your click.</div>':'<span class="smv-summary-empty">'+(venues.length?'No reliable match. Review missing requirements or venue details.':'No approved, verified venues available.')+'</span>';
 }

 function recommendation(v,l){const m=smartMatch(v,l);return !m.insufficient&&!m.hardFail&&m.dataConfidence>=60&&m.score>=55;}
 function assignedVenueSet(){const l=currentAssignmentLead();if(!l)return new Set();return new Set(assignments().filter(a=>String(a.enquiry_id)===String(l.id)&&norm(a.assignment_status)!=='cancelled').map(a=>String(a.venue_id)));}
 function venueRowById(id){try{return (assignmentVenueRows||[]).find(v=>String(v.id)===String(id));}catch(_){return null;}}
 function resetSelectionForLead(){const l=currentAssignmentLead(),id=String(l?.id||'');if(id!==selectionLeadId){selectedNow.clear();smvPreparedKey='';smvRoadBatchKey='';smvSelectionTouched=false;selectionLeadId=id;}}
 function resetAssignmentUiState(){selectedNow.clear();smvPreparedKey='';smvRoadBatchKey='';smvSelectionTouched=false;selectionLeadId='';const controls=document.getElementById('smvMatchTierControls');if(controls){controls.dataset.tier='strong';controls.querySelectorAll('[data-tier]').forEach(b=>b.classList.toggle('active',b.dataset.tier==='strong'));}const panel=document.getElementById('smvWhatsAppQueue');if(panel)panel.hidden=true;document.querySelector('.venue-assignment-note.smv-message-floating')?.classList.remove('smv-message-open');}
 function ensureAssignmentSummary(){const modal=document.getElementById('venueAssignmentModal');if(!modal)return null;const card=modal.querySelector('.venue-assignment-card')||modal.firstElementChild;if(!card)return null;let wrap=document.getElementById('smvAssignmentSummary');if(!wrap){wrap=document.createElement('div');wrap.id='smvAssignmentSummary';wrap.className='smv-assignment-summary smv-assignment-summary-top';wrap.innerHTML='<div id="smvAlreadyAssigned"></div><div id="smvSelectedNow"></div>';const header=card.querySelector('.venue-assignment-header,.modal-header');if(header)header.insertAdjacentElement('afterend',wrap);else card.prepend(wrap);}return wrap;}
 function refreshAssignmentActionUi(){
   const b=document.getElementById('saveVenueAssignment');
   if(!b)return;
   const n=selectedNow.size;
   b.disabled=n===0;
   b.title=n===0?'Select a Best Match or another venue first.':(smvSelectionTouched?'Assign the venues you selected.':'Assign the AI-recommended venue selection.');
   b.textContent=n===0?'Select Venue':(smvSelectionTouched?('Assign '+n+' Selected Venue'+(n===1?'':'s')):('Assign '+n+' Recommended Venue'+(n===1?'':'s')));
 }
 function renderAssignmentSummary(){resetSelectionForLead();const wrap=ensureAssignmentSummary();if(!wrap)return;const already=assignedVenueSet();[...already].forEach(id=>selectedNow.delete(id));const assignedBox=wrap.querySelector('#smvAlreadyAssigned'),selectedBox=wrap.querySelector('#smvSelectedNow');const chips=(ids,removable)=>ids.map(id=>{const v=venueRowById(id),name=clean(v?.venue_name)||'Venue',loc=[v?.area,v?.city].filter(Boolean).join(', ');return `<span class="smv-venue-chip ${removable?'smv-selected-chip':'smv-assigned-chip'}" data-venue-id="${escapeHTML(id)}"><b>${escapeHTML(name)}</b>${loc?` <small>· ${escapeHTML(loc)}</small>`:''}${removable?'<button type="button" class="smv-chip-remove" aria-label="Remove selection">×</button>':'<button type="button" class="smv-unassign-btn" aria-label="Unassign venue">Unassign</button>'}</span>`;}).join('');assignedBox.innerHTML=`<div class="smv-summary-title">Already Assigned <strong>${already.size}</strong></div><div class="smv-chip-row">${already.size?chips([...already],false):'<span class="smv-summary-empty">No venue assigned yet.</span>'}</div>`;selectedBox.innerHTML=`<div class="smv-summary-title">Selected Now <strong>${selectedNow.size}</strong>${selectedNow.size&&!smvSelectionTouched?'<span class="smv-auto-badge">SMART SHORTLIST</span>':''}</div><div class="smv-chip-row">${selectedNow.size?chips([...selectedNow],true):'<span class="smv-summary-empty">No new venue selected. Complete missing requirements or review alternatives below.</span>'}</div>`;if(selectedNow.size&&window.SMVReview){
    const compare=document.createElement('button');compare.type='button';compare.className='smv-compare';compare.textContent='Compare & review';
    compare.onclick=()=>window.SMVReview(currentAssignmentLead(),[...selectedNow].map(venueRowById).filter(Boolean));
    selectedBox.querySelector('.smv-summary-title').append(compare);
   }refreshAssignmentActionUi();}
 function activeAssignment(venueId){const l=currentAssignmentLead();if(!l)return null;return assignments().find(a=>String(a.enquiry_id)===String(l.id)&&String(a.venue_id)===String(venueId)&&norm(a.assignment_status)!=='cancelled')||null;}
 async function unassignVenue(venueId,button){const l=currentAssignmentLead(),a=activeAssignment(venueId),v=venueRowById(venueId);if(!l||!a)return;const name=clean(v?.venue_name)||'this venue';if(!window.confirm('Unassign '+name+' from this customer enquiry?'))return;const db=typeof getSupabaseClient==='function'?getSupabaseClient():null;if(!db){alert('CRM connection is not ready. Please refresh and try again.');return;}const old=button?.textContent;if(button){button.disabled=true;button.textContent='Removing…';}try{const {data,error}=await db.from('venue_enquiry_assignments').update({assignment_status:'cancelled'}).eq('id',a.id).select('*').single();if(error)throw error;const local=assignments().find(x=>String(x.id)===String(a.id));if(local)Object.assign(local,data||{assignment_status:'cancelled'});renderAssignmentSummary();try{renderAssignmentVenues();}catch(_){}refreshCards();try{if(assignedMode)assignedFilter();}catch(_){} }catch(e){console.error('Unassign venue error',e);alert(e?.message||'Unable to unassign this venue. No assignment was changed.');}finally{if(button&&button.isConnected){button.disabled=false;button.textContent=old||'Unassign';}}}
 function installVenueAssistant(){const modal=document.getElementById('leadModal');if(!modal||document.getElementById('smvVenueAssistant'))return;const host=document.getElementById('smvAutomationTools')||modal.querySelector('.detail-section-title');if(!host)return;const box=document.createElement('div');box.id='smvVenueAssistant';box.className='smv-venue-assistant';box.innerHTML='<div class="smv-assistant-head"><div><b>Venue Assistant</b><small>Best matches from current details</small></div><button type="button" id="smvAssistantViewAll">View All Matches</button></div><div id="smvAssistantQuality"></div><div id="smvAssistantBody"><span class="smv-summary-empty">Open a customer enquiry to see recommendations.</span></div>';host.insertAdjacentElement('afterend',box);box.querySelector('#smvAssistantViewAll').onclick=()=>{const l=(()=>{try{return currentLead}catch(_){return null}})();if(l)openVenueAssignmentModal(l.id);};}
 let smvAssistantVenueCache=[],smvAssistantVenueCacheAt=0,smvAssistantVenueLoading=null;
 async function ensureAssistantVenues(){let vs=[];try{vs=Array.isArray(assignmentVenueRows)?assignmentVenueRows:[];}catch(_){}if(vs.length)return vs;if(smvAssistantVenueCacheAt&&Date.now()-smvAssistantVenueCacheAt<180000)return smvAssistantVenueCache;if(smvAssistantVenueLoading)return smvAssistantVenueLoading;const db=typeof getSupabaseClient==='function'?getSupabaseClient():null;if(!db)return[];smvAssistantVenueLoading=(async()=>{try{/*
  Matching suggestions must use the same server-side eligibility source as
  actual assignment. Never suggest expired, unapproved, or unverified venues.
*/const {data,error}=await db.rpc('smv_assignment_venues');if(error)throw error;smvAssistantVenueCache=Array.isArray(data)?data:[];smvAssistantVenueCacheAt=Date.now();return smvAssistantVenueCache;}catch(e){console.warn('Venue Assistant could not load eligible venue data',e);return smvAssistantVenueCache;}finally{smvAssistantVenueLoading=null;}})();return smvAssistantVenueLoading;}
 function installAutomationControls(){const modal=document.getElementById('leadModal');if(modal&&!document.getElementById('smvAutomationTools')){const host=modal.querySelector('.detail-section-title');if(host){const tools=document.createElement('div');tools.id='smvAutomationTools';tools.className='smv-automation-tools';tools.innerHTML='<button type="button" id="smvFindMatchesBtn">⚡ Save & Match Venues</button><button type="button" id="smvQuickRequirementsBtn">＋ Add Requirements</button>';host.insertAdjacentElement('afterend',tools);tools.querySelector('#smvFindMatchesBtn').onclick=async()=>{const l=(()=>{try{return currentLead}catch(_){return null}})();const leadId=l?.id;if(!leadId)return;const btn=tools.querySelector('#smvFindMatchesBtn'),oldLabel=btn.textContent;btn.disabled=true;btn.textContent='Saving…';try{const result=typeof saveModalChanges==='function'?await saveModalChanges():null;if(!result?.ok)return;btn.textContent='Finding matches…';await openVenueAssignmentModal(leadId);}catch(e){console.error('Save & Find Best Matches failed',e);alert(e?.message||'Unable to save and find matches.');}finally{btn.disabled=false;btn.textContent=oldLabel;}};tools.querySelector('#smvQuickRequirementsBtn').onclick=()=>{const panel=document.querySelector('#leadModal .smv-customer-requirements');if(panel){panel.open=true;panel.scrollIntoView({behavior:'smooth',block:'center'});document.getElementById('detailPreferredArea')?.focus();}};}}
 }
 function showWhatsAppQueue(targets,messageText){
   let panel=document.getElementById('smvWhatsAppQueue');
   if(!panel){panel=document.createElement('div');panel.id='smvWhatsAppQueue';panel.className='smv-whatsapp-queue';document.body.appendChild(panel);}
   const rows=targets.map((v,i)=>{
     const url=smvWhatsAppUrl(v,messageText);
     return '<a class="smv-wa-link" data-wa-index="'+i+'" href="'+escapeHTML(url)+'"><strong>'+escapeHTML(clean(v.venue_name)||'Venue')+'</strong><span>Open WhatsApp ↗</span></a>';
   }).join('');
   panel.innerHTML='<div class="smv-wa-head"><div><b>Assignments saved ✓</b><span>Tap a venue to open its partner WhatsApp draft; verify the recipient before sending.</span></div><button type="button" aria-label="Close">×</button></div><div class="smv-wa-list">'+rows+'</div>';
   panel.hidden=false;
   panel.querySelector('.smv-wa-head button').onclick=()=>panel.hidden=true;
   panel.querySelectorAll('.smv-wa-link').forEach(link=>link.addEventListener('click',()=>{
     link.classList.add('smv-wa-opened');
     const label=link.querySelector('span');if(label)label.textContent='Opened ✓';
   }));
 }
 function rearmWhatsAppAssignment(){
   try{window.resetVenueAssignmentSaveState?.();}catch(_){}
   const b=document.getElementById('smvAssignWhatsApp');
   if(b){
     b.disabled=false;
     b.removeAttribute('aria-busy');
     b.textContent='Assign + Partner WhatsApp';
     b.style.pointerEvents='';
   }
 }

 async function handleAssignWhatsAppClick(b){
   if(!b||b.dataset.smvBusy==='1')return;

   /* Always start from the current modal/lead state. This prevents stale selection
      or disabled state from a previous Assign + WhatsApp operation. */
   try{window.resetVenueAssignmentSaveState?.();}catch(_){}
   resetSelectionForLead();

   const l=currentAssignmentLead();
   const checked=[...document.querySelectorAll('#venueAssignmentList .venue-assignment-checkbox:checked:not(:disabled)')]
     .map(x=>String(x.value));
   const ids=[...new Set([...selectedNow].map(String).concat(checked))];

   if(!l||!ids.length){
     alert('Select at least one venue first.');
     rearmWhatsAppAssignment();
     return;
   }

   const targets=ids.map(id=>venueRowById(id)).filter(Boolean);
   if(targets.length!==ids.length){
     alert('One or more selected venues could not be loaded. Please reopen the assignment window and try again.');
     rearmWhatsAppAssignment();
     return;
   }

   const missing=targets.filter(v=>!smvPhone(v));
   if(missing.length){
     alert('WhatsApp/contact number is missing for: '+missing.map(v=>clean(v.venue_name)||'Venue').join(', '));
     rearmWhatsAppAssignment();
     return;
   }

   const partnerRecipients=targets.map(v=>(clean(v.venue_name)||'Venue')+' · +'+smvPhone(v)).join('\n');
   if(!window.confirm('Open manual PARTNER WhatsApp draft(s) for these venue contacts?\n\n'+partnerRecipients+'\n\nThis is separate from the customer auto confirmation. Verify each venue recipient before pressing Send.')){
     rearmWhatsAppAssignment();
     return;
   }

   const messageText=document.getElementById('venueAssignmentNote')?.value||message(l);

   /* Reserve a tab during the actual user click so popup blocking cannot break
      the post-save WhatsApp handoff. */
   let waWindow=null;
   try{
     waWindow=window.open('about:blank','_blank');
     if(waWindow){
       try{
         waWindow.document.title='Opening WhatsApp…';
         waWindow.document.body.innerHTML='<div style="font-family:system-ui;padding:24px;color:#17463d">Saving assignment… Partner WhatsApp draft will open here.</div>';
       }catch(_){}
     }
   }catch(_){waWindow=null;}

   b.dataset.smvBusy='1';
   b.disabled=true;
   b.setAttribute('aria-busy','true');
   b.textContent='Assigning…';

   try{
     const result=await saveVenueAssignments({source:'whatsapp',keepOpen:true});

     if(!result?.ok){
       if(waWindow&&!waWindow.closed)waWindow.close();
       return;
     }

     const created=new Set((result.created||[]).map(String));
     const shareTargets=targets.filter(v=>created.has(String(v.id)));

     if(!shareTargets.length){
       if(waWindow&&!waWindow.closed)waWindow.close();
       alert('No new venue assignment was created, so WhatsApp was not opened.');
       return;
     }

     const firstUrl=smvWhatsAppUrl(shareTargets[0],messageText);
     if(firstUrl){
       if(waWindow&&!waWindow.closed){
         try{waWindow.location.replace(firstUrl);}
         catch(_){waWindow.location.href=firstUrl;}
       }else{
         window.location.href=firstUrl;
         return;
       }
     }

     if(shareTargets.length>1){
       showWhatsAppQueue(shareTargets.slice(1),messageText);
     }else{
       const oldPanel=document.getElementById('smvWhatsAppQueue');
       if(oldPanel)oldPanel.hidden=true;
     }

     /* Prepare the still-open assignment modal for another operation immediately,
        without a page refresh. */
     selectedNow.clear();
     smvPreparedKey='';
     selectionLeadId=String(currentAssignmentLead()?.id||'');
     try{window.resetVenueAssignmentSaveState?.();}catch(_){}
     try{renderAssignmentVenues();}catch(_){}
     try{renderAssignmentSummary();}catch(_){}
   }
   catch(e){
     if(waWindow&&!waWindow.closed)waWindow.close();
     console.error('Assign + WhatsApp failed',e);
     alert(e?.message||'Assignment was not completed, so WhatsApp was not opened.');
   }
   finally{
     delete b.dataset.smvBusy;
     rearmWhatsAppAssignment();
   }
 }

 window.smvHandleAssignWhatsAppClick=handleAssignWhatsAppClick;
 if(document.documentElement.dataset.smvWaDelegated!=='1'){
   document.documentElement.dataset.smvWaDelegated='1';
   document.addEventListener('click',event=>{
     const b=event.target.closest?.('#smvAssignWhatsApp');
     if(!b)return;
     event.preventDefault();
     event.stopImmediatePropagation();
     handleAssignWhatsAppClick(b);
   },true);
 }


 function installWhatsAppAssignment(forceFresh=false){
   const actions=document.querySelector('#venueAssignmentModal .venue-assignment-actions');
   if(!actions)return null;

   let b=document.getElementById('smvAssignWhatsApp');
   if(!b){
     b=document.createElement('button');
     b.id='smvAssignWhatsApp';
     b.type='button';
     b.className='save-btn smv-whatsapp-assign';
     b.textContent='Assign + Partner WhatsApp';
     actions.appendChild(b);
   }

   /* Click handling is delegated once at document capture phase, so it works
      identically on desktop and phone even if the modal is freshly rendered. */
   b.dataset.smvBound='delegated';
   if(forceFresh)delete b.dataset.smvBusy;
   rearmWhatsAppAssignment();
   return b;
 }
 function installAssignmentCloseReset(){const modal=document.getElementById('venueAssignmentModal');if(!modal||modal.dataset.smvResetInstalled==='1')return;modal.dataset.smvResetInstalled='1';const close=()=>setTimeout(()=>{if(modal.hidden)resetAssignmentUiState();},0);document.getElementById('closeVenueAssignmentModal')?.addEventListener('click',close);document.getElementById('cancelVenueAssignment')?.addEventListener('click',close);modal.addEventListener('click',e=>{if(e.target===modal)close();});}
 function smvFreshAssignmentLead(){const l=currentAssignmentLead();if(!l)return l;try{const latest=leads().find(x=>String(x.id)===String(l.id));if(latest&&latest!==l)Object.assign(l,latest);else if(latest)Object.assign(l,latest);}catch(_){}return l;}
 function installAssignmentRenderer(){try{renderAssignmentVenues=function(){smvFreshAssignmentLead();const list=document.getElementById('venueAssignmentList'),c=document.getElementById('assignmentVenueCount');if(!list||!assignmentCurrentLead)return;resetSelectionForLead();const already=assignedVenueSet();smvPrepareAssignment();fillMessage();let controls=document.getElementById('smvMatchTierControls');if(!controls){controls=document.createElement('div');controls.id='smvMatchTierControls';controls.className='smv-match-tier-controls';controls.innerHTML='<div class="smv-match-panel-title"><div><b>Smart Venue Matches</b><span>Fit, brief completeness and venue evidence are separate. Availability and final quote require confirmation.</span></div><strong id="smvReliableMatchCount">0 new strong</strong></div><div class="smv-match-panel-tabs"><button type="button" data-tier="strong" class="active">★ Best Matches</button><button type="button" data-tier="possible">Possible / Review</button><button type="button" data-tier="all">All Venues</button><button type="button" data-tier="assigned">Assigned</button><button type="button" data-tier="excluded">Excluded</button></div>';list.parentElement?.insertBefore(controls,list);controls.onclick=e=>{const b=e.target.closest('[data-tier]');if(!b)return;controls.querySelectorAll('button').forEach(x=>x.classList.toggle('active',x===b));controls.dataset.tier=b.dataset.tier;renderAssignmentVenues();};}const selectedPossible=[...selectedNow].some(id=>{const venue=(assignmentVenueRows||[]).find(v=>String(v.id)===String(id));return venue&&smvMatchTier(smartMatch(venue,assignmentCurrentLead))==='possible';});if(selectedPossible){controls.dataset.tier='all';controls.querySelectorAll('[data-tier]').forEach(button=>button.classList.toggle('active',button.dataset.tier==='all'));}const hasStrong=(assignmentVenueRows||[]).some(v=>smvMatchTier(smartMatch(v,assignmentCurrentLead))==='strong');
let tier=controls.dataset.tier||'strong';
// Best Matches is intentionally strict. Do not silently switch the user to
// Possible 55%+; that is a separate review tab the staff can open manually.
if(tier==='strong'&&!hasStrong){
  tier='strong';
}
let venues=(assignmentVenueRows||[]).filter(v=>{if(!assignmentSearch)return true;const searchable=norm([v.venue_name,v.contact_person,v.city,v.area,v.address,v.venue_type,v.food_options,v.facilities,v.description,v.capacity_min,v.capacity_max,v.price_min_per_person,v.price_max_per_person,v.parking_available===true?'parking':'',v.indoor_available===true?'indoor hall':'',v.outdoor_available===true?'outdoor lawn':'',v.food_veg===true?'veg vegetarian':'',v.food_non_veg===true?'non veg nonvegetarian':'',Number(v.room_count)>0?'room rooms '+Number(v.room_count):''].filter(Boolean).join(' '));const words=norm(assignmentSearch).split(/\s+/).filter(Boolean);return words.every(word=>(word==='room'||word==='rooms')?Number(v.room_count)>0:/^\d+$/.test(word)?searchable.split(/[^0-9]+/).includes(word):searchable.includes(word));}).filter(v=>{
  const isAssigned=already.has(String(v.id));

  /* Assigned venues stay visible in the matching views so staff can see
     the exact venue + matching reasons that led to the assignment. */
  if(tier==='assigned')return isAssigned;

  const m=smartMatch(v,assignmentCurrentLead);

  /* All = every operational approved+verified venue. Venue names such as
     "Test Venue" are legitimate records and must never be excluded by name. */
  if(tier==='all')return true;

  if(tier==='strong')return isAssigned || (!['paused','cancelled'].includes(norm(v.plan_status))&&smvMatchTier(m)==='strong');
  if(tier==='possible')return isAssigned || ['strong','possible','requirements','incomplete'].includes(smvMatchTier(m));
  if(tier==='excluded')return m.hardFail;
  return true;
});venues.sort((a,b)=>smvCompareMatches({v:a,m:smartMatch(a,assignmentCurrentLead)},{v:b,m:smartMatch(b,assignmentCurrentLead)}));const reliableCount=(assignmentVenueRows||[]).filter(v=>!already.has(String(v.id))&&!['paused','cancelled'].includes(norm(v.plan_status))&&smvMatchTier(smartMatch(v,assignmentCurrentLead))==='strong').length;const reliableEl=document.getElementById('smvReliableMatchCount');if(reliableEl)reliableEl.textContent=reliableCount+' new strong';if(c){const assignedShown=venues.filter(v=>already.has(String(v.id))).length;c.textContent=`${venues.length} shown${assignedShown?' · '+assignedShown+' already assigned':''}`;}if(!venues.length){
  // Assigned is an intentional filtered view. Never replace it with All Venues.
  if(tier==='assigned'){
    list.innerHTML='<div class="venue-assignment-empty">No venues are currently assigned to this customer enquiry.</div>';
    renderAssignmentSummary();
    return;
  }

}
if(!venues.length){list.innerHTML='<div class="venue-assignment-empty">'+(assignmentSearch?'No venues match this search.':tier==='strong'?'No new strong match. Review Possible / Review or All Venues; confirm missing requirements.':tier==='possible'?'No provisional matches. Review All Venues or update customer requirements.':tier==='excluded'?'No excluded matches in this view.':'No approved and verified venues are available.')+'</div>';renderAssignmentSummary();return;}list.innerHTML=venues.map(v=>{const id=String(v.id),assigned=already.has(id)||isVenueAlreadyAssigned(v.id),planStatus=norm(v?.plan_status),planExpired=Boolean(v?.plan_expires_at&&new Date(v.plan_expires_at)<new Date(new Date().toDateString())),planInactive=['paused','cancelled'].includes(planStatus),checked=assigned||selectedNow.has(id),match=smartMatch(v,assignmentCurrentLead),rec=recommendation(v,assignmentCurrentLead),tierLabel=(match.specificArea&&!match.areaMatch&&!match.hardFail?(match.reasons.includes('Nearby area')?'Nearby area':match.reasons.includes('Same city · nearby')?'Same city · nearby':match.warnings.includes('Same city · wider area')?'Same city · wider area':match.warnings.includes('Regional alternative')?'Regional alternative':'Location Alternative'):({requirements:'Need requirements',excluded:'Excluded',incomplete:'Venue data incomplete',strong:'Strong Match',possible:'Possible Match',low:'Low Match'})[smvMatchTier(match)]),matchChips=match.reasons.slice(0,4).map(x=>'<span class="smv-match-chip smv-match-ok">✓ '+escapeHTML(x)+'</span>').join('')+match.warnings.slice(0,2).map(x=>'<span class="smv-match-chip smv-match-warn">'+escapeHTML(x)+'</span>').join(''),cap=v.capacity_min||v.capacity_max?`${clean(v.capacity_min)||'—'}–${clean(v.capacity_max)||'—'}`:'Capacity not set',price=v.price_min_per_person||v.price_max_per_person?`₹${clean(v.price_min_per_person)||'—'}–₹${clean(v.price_max_per_person)||'—'}/person`:'Price not set',rooms=v.room_count!==null&&v.room_count!==undefined&&String(v.room_count)!==''?`${clean(v.room_count)} room${Number(v.room_count)===1?'':'s'}`:'Rooms not set',location=[v.area,v.city].filter(Boolean).join(' • ')||'Location not set',distanceLabel=match.distanceKm!==null?(match.distanceMode==='road'?'🚗 '+match.distanceKm.toFixed(1)+' km'+(match.roadMinutes!==null?' · ~'+Math.max(1,Math.round(match.roadMinutes))+' min':''):'🧭 ≈'+match.distanceKm.toFixed(1)+' km straight-line'):'Distance not available';return `<label class="venue-assignment-item ${assigned?'smv-already-assigned-row smv-assigned-disabled':planInactive?'smv-inactive-plan-row':smvMatchTier(match)==='strong'?'smv-premium-match-row':''}" title="${planInactive&&!assigned?'Cannot assign: venue partner plan is '+(planStatus||'inactive')+'. Renew/reactivate the plan before assigning new enquiries.':planExpired&&!assigned?'Plan has expired, but assignment is currently allowed. Renew the venue plan when appropriate.':''}"><input type="checkbox" class="venue-assignment-checkbox" value="${escapeHTML(v.id)}" ${checked?'checked':''} ${assigned||planInactive?'disabled':''}><div class="venue-assignment-item-main"><div class="venue-assignment-item-title"><strong>${escapeHTML(v.venue_name||'Unnamed Venue')}</strong>${assigned?'<span class="smv-assigned-badge">Already Assigned</span>':match.hardFail?'<span class="smv-match-low">Excluded · must-have failed</span>':match.insufficient?'<span class="smv-match-low">Need more requirements</span>':'<span class="'+(smvMatchTier(match)==='strong'?'venue-assignment-recommended':'smv-match-score')+'">'+match.score+'% assessed fit · '+tierLabel+' · venue data '+match.dataConfidence+'%</span>'}</div><div class="venue-assignment-item-meta"><span>📍 ${escapeHTML(location)}</span>${distanceLabel?'<span>'+escapeHTML(distanceLabel)+(match.distanceOrigin?' · from '+escapeHTML(match.distanceOrigin):'')+'</span>':''}${match.matchedSpace?'<span>'+escapeHTML('Space: '+(match.matchedSpace.name||match.matchedSpace.kind))+'</span>':''}${match.packagePrice?'<span>'+escapeHTML('Meal ₹'+match.packagePrice+'/person')+'</span>':''}<span>👥 ${escapeHTML(cap)}</span>${price!=='Price not set'?'<span>'+escapeHTML(price)+'</span>':''}${rooms!=='Rooms not set'&&Number(v.room_count)>0?'<span>🛏️ '+escapeHTML(rooms)+'</span>':''}<span>${escapeHTML(v.venue_type||'Venue')}</span></div><div class="smv-match-reasons">${matchChips}</div><div class="smv-readiness">${smvReadiness(v,assignmentCurrentLead).map(x=>'<span>'+escapeHTML(x)+'</span>').join('')}</div></div><span class="venue-assignment-item-status">${planInactive&&!assigned?((planStatus==='cancelled')?'Cancelled · Cannot assign':'Paused · Cannot assign'):assigned?'Verified · Already assigned':planExpired?'Expired · Assignment allowed':'Verified'}</span>${assigned?'<button type="button" class="smv-assignment-whatsapp" data-assigned-venue-whatsapp="true" data-venue-name="'+escapeHTML(v.venue_name||'Assigned Venue')+'" '+(assignedVenueWhatsAppPhone()?'':'disabled')+' title="Open a pre-filled WhatsApp message to the customer">WhatsApp</button>':''}<button type="button" class="smv-assignment-hide" data-hide-venue-id="${escapeHTML(v.id)}" data-hide-venue-name="${escapeHTML(v.venue_name||'Unnamed Venue')}">Hide</button></label>`;}).join('');
if(!smvLeadPoint(assignmentCurrentLead)&&smvGeoQueryForLead(assignmentCurrentLead)&&Date.now()-smvGeoKickAt>5000){
  smvGeoKickAt=Date.now();
  setTimeout(()=>{try{smvRefreshAssignmentGeo();}catch(_){}},0);
}
list.querySelectorAll('.venue-assignment-checkbox').forEach(checkbox=>{
  checkbox.addEventListener('change',()=>{
    if(checkbox.disabled)return;
    const id=String(checkbox.value);
    smvSelectionTouched=true;
    if(checkbox.checked)selectedNow.add(id);
    else selectedNow.delete(id);
    renderAssignmentSummary();
  });
});
renderAssignmentSummary();};}catch(e){console.warn('Assignment renderer could not be installed',e);}}
 async function openVenueHistory(venue){let modal=document.getElementById('smvVenueHistoryModal');if(!modal){modal=document.createElement('div');modal.id='smvVenueHistoryModal';modal.className='modal-overlay';modal.innerHTML=`<div class="smv-history-card"><div class="smv-history-head"><div><div class="venue-kicker">VENUE ASSIGNMENT HISTORY</div><h2 id="smvHistoryTitle">Venue</h2><p>Track every enquiry assigned to this venue.</p></div><button type="button" id="smvHistoryClose" class="close-modal">×</button></div><div class="smv-history-filters"><select id="smvHistoryRange"><option value="all">All time</option><option value="today">Today</option><option value="week">This week</option><option value="month">This month</option><option value="year">This year</option><option value="custom">Custom dates</option></select><input type="date" id="smvHistoryFrom" hidden><input type="date" id="smvHistoryTo" hidden><button type="button" id="smvHistoryApply" class="secondary-btn">Apply</button><strong id="smvHistoryCount">0 assigned</strong></div><div id="smvHistoryBody" class="smv-history-body">Loading…</div></div>`;document.body.appendChild(modal);modal.querySelector('#smvHistoryClose').onclick=()=>{modal.hidden=true;document.body.style.overflow='';};modal.querySelector('#smvHistoryRange').onchange=e=>{const custom=e.target.value==='custom';modal.querySelector('#smvHistoryFrom').hidden=!custom;modal.querySelector('#smvHistoryTo').hidden=!custom;};modal.querySelector('#smvHistoryApply').onclick=()=>loadVenueHistory(modal.dataset.venueId);}
 modal.dataset.venueId=String(venue.id);modal.querySelector('#smvHistoryTitle').textContent=venue.venue_name||'Venue';modal.hidden=false;document.body.style.overflow='hidden';await loadVenueHistory(venue.id);}
 function smvHistoryRange(mode,fromText='',toText='',now=new Date()){
   const offset=330*60000,local=new Date(now.getTime()+offset),y=local.getUTCFullYear(),m=local.getUTCMonth(),d=local.getUTCDate();
   const at=(year,month,day)=>new Date(Date.UTC(year,month,day)-offset);
   const day=at(y,m,d),week=at(y,m,d-(local.getUTCDay()+6)%7),month=at(y,m,1);
   let from=null,to=null;
   if(mode==='today'){from=day;to=at(y,m,d+1)}
   if(mode==='week'){from=week;to=new Date(week.getTime()+7*86400000)}
   if(mode==='month'){from=month;to=at(y,m+1,1)}
   if(mode==='year'){from=at(y,0,1);to=at(y+1,0,1)}
   if(mode==='custom'){if(fromText)from=new Date(fromText+'T00:00:00+05:30');if(toText)to=new Date(new Date(toText+'T00:00:00+05:30').getTime()+86400000)}
   return {from,to,day,week,month};
 }
 async function loadVenueHistory(venueId){const db=typeof getSupabaseClient==='function'?getSupabaseClient():null,modal=document.getElementById('smvVenueHistoryModal'),body=modal?.querySelector('#smvHistoryBody');if(!db||!modal||!body)return;body.textContent='Loading assigned enquiries…';let q=db.from('venue_enquiry_assignments').select('*').eq('venue_id',venueId).neq('assignment_status','cancelled').order('assigned_at',{ascending:false});const mode=modal.querySelector('#smvHistoryRange').value,now=new Date();const bounds=smvHistoryRange(mode,modal.querySelector('#smvHistoryFrom').value,modal.querySelector('#smvHistoryTo').value,now);if(bounds.from)q=q.gte('assigned_at',bounds.from.toISOString());if(bounds.to)q=q.lt('assigned_at',bounds.to.toISOString());const {data:a,error}=await q;if(error){body.textContent='Unable to load assignment history: '+error.message;return;}const rows=a||[];modal.querySelector('#smvHistoryCount').textContent=`${rows.length} assigned`;let summary=modal.querySelector('#smvHistorySummary');if(!summary){summary=document.createElement('div');summary.id='smvHistorySummary';summary.className='smv-history-summary';modal.querySelector('.smv-history-filters')?.insertAdjacentElement('afterend',summary);}try{const {data:allRows}=await db.from('venue_enquiry_assignments').select('assigned_at,assignment_status').eq('venue_id',venueId).neq('assignment_status','cancelled');const all=allRows||[],startDay=bounds.day,startWeek=bounds.week,startMonth=bounds.month,countSince=d=>all.filter(x=>new Date(x.assigned_at)>=d).length;summary.innerHTML='<div><span>Total Assigned</span><b>'+all.length+'</b></div><div><span>This Month</span><b>'+countSince(startMonth)+'</b></div><div><span>This Week</span><b>'+countSince(startWeek)+'</b></div><div><span>Today</span><b>'+countSince(startDay)+'</b></div>';}catch(_){summary.innerHTML='';}if(!rows.length){body.innerHTML='<div class="venue-assignment-empty">No assigned enquiries in this time period.</div>';return;}const ids=[...new Set(rows.map(x=>x.enquiry_id).filter(Boolean))];const {data:ls,error:le}=await db.from('customer_enquiries').select('*').in('id',ids);if(le){body.textContent='Assignments found, but customer details could not be loaded: '+le.message;return;}const map=new Map((ls||[]).map(l=>[String(l.id),l]));body.innerHTML=`<div class="smv-history-table-wrap"><table class="smv-history-table"><thead><tr><th>Assigned</th><th>Customer</th><th>Contact</th><th>Event</th><th>Event Date</th><th>Guests</th><th>Location</th><th>Status</th><th>Requirements / Notes</th></tr></thead><tbody>${rows.map(a=>{const l=map.get(String(a.enquiry_id))||{};return `<tr><td>${escapeHTML(fmtDate(a.assigned_at||a.created_at))}</td><td><strong>${escapeHTML(l.customer_name||'—')}</strong></td><td>${escapeHTML(l.mobile||'—')}<br><small>${escapeHTML(l.email||'')}</small></td><td>${escapeHTML(l.occasion||'—')}</td><td>${escapeHTML(fmtDate(l.event_date))}</td><td>${escapeHTML(l.guests||'—')}</td><td>${escapeHTML(l.location||'—')}</td><td>${escapeHTML(a.assignment_status||l.status||'assigned')}</td><td>${escapeHTML([l.requirements,l.internal_notes,l.contact_remark].filter(Boolean).join(' | ')||'—')}</td></tr>`;}).join('')}</tbody></table></div>`;}
 function venueById(id){try{return (Array.isArray(allVenues)?allVenues:[]).find(v=>String(v.id)===String(id));}catch(_){return null;}}
 function installUnassignClicks(){
   if(document.documentElement.dataset.smvUnassignBridge==='1')return;
   document.documentElement.dataset.smvUnassignBridge='1';
   document.addEventListener('click',e=>{
     const b=e.target.closest?.('.smv-unassign-btn');
     if(!b)return;
     const chip=b.closest('.smv-venue-chip');
     const id=chip?.dataset.venueId;
     if(!id||b.dataset.smvBusy==='1')return;
     e.preventDefault();
     e.stopImmediatePropagation();
     b.dataset.smvBusy='1';
     Promise.resolve(unassignVenue(id,b)).finally(()=>{delete b.dataset.smvBusy;});
   },true);
}
 function installVenueHistoryClicks(){document.addEventListener('click',e=>{const row=e.target.closest?.('#venueTableBody tr');if(!row)return;const cell=e.target.closest('td:first-child');if(!cell||e.target.closest('button,a,input,select'))return;const edit=row.querySelector('[data-venue-id]');const id=edit?.dataset.venueId;if(!id)return;const v=venueById(id);if(v){e.preventDefault();openVenueHistory(v);}});}

 function smvConversationConsole(){
   const l=currentAssignmentLead(); if(!l)return;
   const s=smvLeadSpec(l), wrap=ensureAssignmentSummary(); if(!wrap)return;
   let box=document.getElementById('smvCustomerBrief');
   if(!box){box=document.createElement('section');box.id='smvCustomerBrief';box.className='smv-customer-brief';wrap.insertAdjacentElement('afterend',box);}
   const missing=smvRequirementChecklist(l).filter(x=>!x.ready),brief=smvCompleteness(l),conflicts=smvRequirementConflicts(l);
   const details=[
     ['EVENT',smvPretty(s.occasion)||'—'],
     ['DATE',fmtDate(l.event_date)],
     ['GUESTS',s.guests?String(s.guests):'—'],
     ['LOCATION',smvPretty(s.location)||'—'],
     ['BUDGET',s.budget?'₹'+Number(s.budget).toLocaleString('en-IN')+'/person':'—'],
     ['FOOD',food(l)||'—'],
     ['ROOMS',s.rooms?String(s.rooms):s.inferred.rooms===0||l.rooms_required===0?'Not required':'—']
   ];
   box.innerHTML='<div class="smv-brief-line">'+
     '<div class="smv-brief-customer"><span class="smv-brief-kicker">CUSTOMER</span><b>'+escapeHTML(clean(l.customer_name)||'Customer')+'</b></div>'+
     '<div class="smv-brief-fields">'+details.map(x=>'<span><em>'+escapeHTML(x[0])+'</em><b>'+escapeHTML(x[1])+'</b></span>').join('')+'</div>'+
     '<div class="smv-brief-actions"><span class="smv-brief-missing">'+('Brief '+brief.percent+'% · '+(missing.length?'Ask: '+missing.map(x=>escapeHTML(x.label)).join(' · '):'Core details ✓')+(conflicts.length?' · Review conflicting details':''))+'</span><button type="button" id="smvOpenFullMatch">Match Details ↗</button></div>'+
   '</div>';
   box.querySelector('#smvOpenFullMatch')?.addEventListener('click',()=>smvOpenFullMatchView(l));
 } function styles(){const s=document.createElement('style');s.id='smvOpsPatch';s.textContent=`.smv-customer-brief{border:1px solid #d7e9e3;border-radius:11px;background:#fff;padding:8px 10px;margin:0 0 7px}.smv-brief-head{display:flex;align-items:center;justify-content:space-between;gap:8px}.smv-brief-kicker{font-size:8px;letter-spacing:.1em;color:#08745d;font-weight:900;margin-right:7px}.smv-brief-head>b{font-size:12px;color:#174b40}.smv-brief-head small{display:block;color:#7b918c;font-size:9px;margin-top:2px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:600px}.smv-brief-actions button,.smv-brief-foot button{border:1px solid #b7d8ce;background:#fff;color:#08745d;border-radius:7px;padding:5px 8px;font-size:9px;font-weight:800;cursor:pointer}.smv-brief-grid{display:grid;grid-template-columns:repeat(8,minmax(0,1fr));gap:5px;margin-top:7px}.smv-brief-pill{background:#f6faf8;border:1px solid #e3eee9;border-radius:7px;padding:5px;min-width:0}.smv-brief-pill span{display:block;font-size:7px;color:#78918a;font-weight:800}.smv-brief-pill b{display:block;margin-top:2px;font-size:9px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.smv-brief-foot{display:flex;align-items:center;justify-content:space-between;margin-top:6px;font-size:9px;color:#607c74}.smv-match-modal{position:fixed;inset:0;background:rgba(3,27,24,.48);z-index:99999;display:flex;align-items:center;justify-content:center;padding:18px}.smv-match-card{width:min(900px,96vw);max-height:88vh;overflow:auto;background:#fff;border-radius:16px;padding:15px;box-shadow:0 25px 80px rgba(0,0,0,.25)}.smv-match-head{display:flex;justify-content:space-between;align-items:flex-start;border-bottom:1px solid #e4efeb;padding-bottom:9px}.smv-match-head span{font-size:8px;letter-spacing:.1em;color:#08745d;font-weight:900}.smv-match-head h2{margin:3px 0;font-size:18px;color:#174b40}.smv-match-head button{border:0;background:transparent;font-size:24px;color:#58736d;cursor:pointer}.smv-match-brief{display:flex;justify-content:space-between;gap:10px;padding:9px 0;font-size:11px}.smv-match-brief span{color:#6c857e}.smv-match-list{display:grid;gap:6px}.smv-match-row{display:grid;grid-template-columns:2fr 55px 110px;gap:8px;align-items:center;border:1px solid #e2eee9;border-radius:9px;padding:8px;background:#fbfefd}.smv-match-row>b,.smv-match-row>strong{color:#08745d}.smv-match-row small{display:block;color:#839790;font-size:8px;margin-top:2px}.smv-match-row p{grid-column:1/-1;margin:0;color:#55716a;font-size:9px}@media(max-width:900px){.smv-brief-grid{grid-template-columns:repeat(4,minmax(0,1fr))}.smv-brief-head small{max-width:300px}}@media(max-width:600px){.smv-brief-grid{grid-template-columns:repeat(2,minmax(0,1fr))}.smv-match-row{grid-template-columns:1fr 55px}.smv-match-row>span{grid-column:2;grid-row:1}.smv-match-row p{grid-column:1/-1}}.smv-customer-brief{border:1px solid #d7e9e3;border-radius:14px;background:#fbfefd;padding:12px;margin:0 0 10px}.smv-brief-head{display:flex;justify-content:space-between;gap:12px;align-items:flex-start}.smv-brief-kicker{font-size:9px;letter-spacing:.1em;color:#08745d;font-weight:900}.smv-brief-head h3{margin:3px 0;color:#174b40;font-size:16px}.smv-brief-head small{color:#7b918c}.smv-brief-actions button,.smv-brief-matchbar button{border:1px solid #b7d8ce;background:#fff;color:#08745d;border-radius:8px;padding:7px 10px;font-size:10px;font-weight:800;cursor:pointer}.smv-brief-grid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:6px;margin-top:10px}.smv-brief-pill{background:#f5faf8;border:1px solid #e2eee9;border-radius:8px;padding:7px;min-width:0}.smv-brief-pill span{display:block;font-size:8px;color:#79918b;font-weight:800;text-transform:uppercase}.smv-brief-pill b{display:block;margin-top:3px;font-size:11px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.smv-brief-lower{display:grid;grid-template-columns:1.5fr 1fr;gap:8px;margin-top:8px}.smv-brief-lower>div{background:#fff;border:1px solid #e1eee9;border-radius:9px;padding:9px}.smv-brief-lower strong{font-size:10px;color:#456b63}.smv-brief-lower p{font-size:10px;line-height:1.45;margin:5px 0 0;color:#42635b;max-height:70px;overflow:auto;white-space:pre-wrap}.smv-ask-chip,.smv-ready-chip{display:inline-block;margin:3px 3px 0 0;padding:4px 7px;border-radius:12px;background:#fff5d9;border:1px solid #ead18a;font-size:9px}.smv-ready-chip{background:#eaf7f2;border-color:#b9e2d5;color:#08745d}.smv-brief-matchbar{display:flex;align-items:center;gap:10px;margin-top:9px;padding-top:9px;border-top:1px solid #e5efec;font-size:10px}.smv-brief-matchbar span{color:#728a83;flex:1}.smv-quick-matches{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:6px;margin-top:7px}.smv-quick-matches article{border:1px solid #dfebe7;background:#fff;border-radius:9px;padding:8px}.smv-quick-matches b{font-size:10px}.smv-quick-matches small{display:block;color:#82958f;font-size:8px;margin-top:2px}.smv-quick-matches>article>strong{display:block;color:#08745d;font-size:15px;margin-top:5px}.smv-quick-matches p{font-size:8px;line-height:1.3;color:#55716a;margin:4px 0 0}@media(max-width:900px){.smv-brief-grid{grid-template-columns:repeat(2,minmax(0,1fr))}.smv-brief-lower{grid-template-columns:1fr}.smv-quick-matches{grid-template-columns:repeat(2,minmax(0,1fr))}.smv-brief-head{flex-direction:column}}.crm-main>.stats-grid{display:none!important}#leadWorkViews.lead-work-views{display:grid!important;grid-template-columns:repeat(7,minmax(0,1fr))!important;gap:6px!important;padding:6px 9px!important;margin:0!important}#leadWorkViews button{min-height:43px!important;padding:5px 8px!important;border:1px solid #d6e9e3!important;border-radius:10px!important;background:#fff!important;color:#355b53!important;display:flex!important;align-items:center!important;justify-content:space-between!important;font-size:10.5px!important;font-weight:750!important}#leadWorkViews button strong{font-size:18px!important;color:#08745d!important}#leadWorkViews button[aria-pressed=true]{background:#eef9f5!important;border-color:#92cdbc!important}.venue-assignment-card{width:min(1180px,96vw)!important;max-width:1180px!important;max-height:94vh!important;overflow-y:auto!important}.venue-assignment-list{min-height:160px!important;max-height:32vh!important;overflow:auto!important}.venue-assignment-note textarea,#venueAssignmentNote{width:100%!important;min-height:135px!important;max-height:190px!important;resize:vertical!important;font-size:12px!important;line-height:1.45!important}.venue-assignment-actions{position:sticky!important;bottom:0!important;background:#fff!important;padding-top:8px!important;z-index:4!important}.smv-assignment-summary{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin:8px 0 10px;padding:0 1px}.smv-assignment-summary-top{position:sticky;top:0;z-index:8;background:#fff;padding-top:8px!important;padding-bottom:5px!important;border-bottom:1px solid #e6f0ed}.smv-assignment-summary>div{border:1px solid #d8ebe5;border-radius:10px;padding:8px;background:#f8fcfb;min-width:0}.smv-summary-title{display:flex;justify-content:space-between;align-items:center;color:#456b63;font-size:10px;font-weight:800;text-transform:uppercase;letter-spacing:.04em;margin-bottom:6px}.smv-summary-title strong{background:#e0f4ed;color:#08745d;border-radius:12px;padding:2px 7px;font-size:11px}.smv-chip-row{display:flex;gap:5px;flex-wrap:wrap;max-height:76px;overflow:auto}.smv-venue-chip{display:inline-flex;align-items:center;gap:3px;border-radius:16px;padding:5px 8px;font-size:10.5px;line-height:1.2}.smv-assigned-chip{background:#e9f7f2;border:1px solid #b9e2d5;color:#175f51}.smv-selected-chip{background:#fff5d9;border:1px solid #ead18a;color:#684f08}.smv-venue-chip small{font-size:9px;opacity:.75}.smv-chip-check{font-size:9px;font-weight:800;color:#08745d;margin-left:3px}.smv-chip-remove{border:0;background:transparent;color:#8b6200;font-size:16px;line-height:12px;padding:0 1px;cursor:pointer}.smv-summary-empty{font-size:10px;color:#8ba09b;font-style:italic}.smv-auto-badge{display:inline-flex;align-items:center;padding:2px 6px;border-radius:9px;background:#eaf7f2;color:#08745d;font-size:7px;font-weight:900;letter-spacing:.04em;margin-left:6px}.smv-assigned-badge{font-size:8px;font-weight:800;text-transform:uppercase;background:#e2f4ee;color:#08745d;border-radius:10px;padding:3px 6px}.smv-already-assigned-row{background:#f3faf7!important;opacity:.85}#venueTableBody td:first-child{cursor:pointer!important}#venueTableBody td:first-child strong{text-decoration:underline;text-decoration-style:dotted;text-underline-offset:3px}.smv-history-card{width:min(1380px,97vw);max-height:94vh;overflow:auto;background:#fff;border-radius:18px;padding:18px;box-shadow:0 25px 80px rgba(0,0,0,.25)}.smv-history-head{display:flex;justify-content:space-between;gap:15px;align-items:flex-start}.smv-history-head h2{margin:4px 0;color:#075f4d}.smv-history-head p{margin:0;color:#6d817c}.smv-history-filters{display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin:15px 0;padding:10px;background:#f5fbf9;border:1px solid #d8ebe5;border-radius:12px}.smv-history-filters select,.smv-history-filters input{height:35px;border:1px solid #cfe3dd;border-radius:9px;padding:0 9px;background:#fff}.smv-history-filters strong{margin-left:auto;color:#08745d;font-size:16px}.smv-history-table-wrap{overflow:auto}.smv-history-table{width:100%;min-width:1150px;border-collapse:collapse}.smv-history-table th{background:#f3faf7;color:#52716a;font-size:9px;text-transform:uppercase;letter-spacing:.05em;text-align:left;padding:8px;border-bottom:1px solid #dcebe7}.smv-history-table td{font-size:11px;color:#254a43;padding:9px 8px;border-bottom:1px solid #edf4f2;vertical-align:top;max-width:260px;white-space:normal;word-break:break-word}@media(max-width:1000px){#leadWorkViews.lead-work-views{grid-template-columns:repeat(4,minmax(0,1fr))!important}.smv-assignment-summary{grid-template-columns:1fr}}`;s.textContent+=`
.smv-customer-brief{padding:7px 10px!important;margin:0 0 8px!important;border:1px solid #d7e9e3!important;border-radius:10px!important;background:#fbfefd!important}
.smv-brief-line{display:flex!important;align-items:center!important;gap:10px!important;min-width:0!important}
.smv-brief-customer{display:flex!important;align-items:center!important;gap:6px!important;min-width:145px!important;white-space:nowrap!important}
.smv-brief-customer .smv-brief-kicker{font-size:9px!important;letter-spacing:.08em!important;margin:0!important}
.smv-brief-customer>b{font-size:12px!important;color:#174b40!important}
.smv-brief-fields{display:flex!important;align-items:center!important;gap:5px!important;flex:1!important;min-width:0!important;overflow:hidden!important}
.smv-brief-fields>span{display:flex!important;align-items:baseline!important;gap:4px!important;padding:5px 7px!important;border:1px solid #e0ece8!important;border-radius:7px!important;background:#f6faf8!important;min-width:0!important;white-space:nowrap!important}
.smv-brief-fields em{font-style:normal!important;font-size:8px!important;color:#78918a!important;font-weight:800!important}
.smv-brief-fields b{font-size:11px!important;color:#315a51!important;overflow:hidden!important;text-overflow:ellipsis!important}
.smv-brief-actions{display:flex!important;align-items:center!important;gap:7px!important;flex-shrink:0!important}
.smv-brief-missing{font-size:10px!important;color:#8a6a17!important;white-space:nowrap!important}
.smv-brief-actions button{padding:6px 9px!important;border-radius:7px!important;font-size:10px!important;font-weight:800!important;white-space:nowrap!important}
#smvMatchTierControls .smv-match-panel-title b{font-size:13px!important}
#smvMatchTierControls .smv-match-panel-title span{font-size:10px!important;line-height:1.35!important}
#smvMatchTierControls .smv-match-panel-title strong{font-size:11px!important}
#smvMatchTierControls .smv-match-panel-tabs{gap:6px!important}
#smvMatchTierControls .smv-match-panel-tabs button{font-size:10px!important;padding:7px 9px!important;min-height:32px!important}
.venue-assignment-item-title strong{font-size:13px!important}
.venue-assignment-item-meta{font-size:10px!important}
.smv-match-chip{font-size:9px!important}
.smv-readiness span{font-size:9px!important}
@media(max-width:900px){.smv-brief-line{flex-wrap:wrap!important}.smv-brief-fields{order:3;width:100%!important;overflow-x:auto!important}.smv-brief-customer{min-width:0!important;flex:1!important}}
@media(max-width:600px){.smv-brief-fields{display:grid!important;grid-template-columns:repeat(2,minmax(0,1fr))!important}.smv-brief-fields>span{min-width:0!important}.smv-brief-actions{margin-left:auto!important}.smv-brief-missing{font-size:9px!important}}
`;document.head.appendChild(s);}
 window.smvSelectionForLead=id=>String(id)===selectionLeadId?[...selectedNow]:[];
 window.smvGetAssignmentSelection=()=>[...selectedNow];
 window.smvAssignmentSelectionTouched=()=>smvSelectionTouched;
 window.smvRemoveAssignmentSelection=id=>{selectedNow.delete(String(id));smvSelectionTouched=true;try{renderAssignmentSummary();}catch(_){}};



 function boot(){if(installed||!document.getElementById('leadWorkViews')||typeof renderAssignmentVenues!=='function'||typeof openVenueAssignmentModal!=='function')return;installed=true;styles();installAssignmentCloseReset();installAssignmentRenderer();installUnassignClicks();installVenueHistoryClicks();installAutomationControls();installVenueAssistant();installWhatsAppAssignment();renderCards();const m=document.getElementById('venueAssignmentModal');if(m)new MutationObserver(()=>{if(!m.hidden)setTimeout(()=>{resetAssignmentUiState();try{window.resetVenueAssignmentSaveState?.();}catch(_){}installWhatsAppAssignment(true);resetSelectionForLead();fillMessage();try{renderAssignmentVenues();}catch(_){}renderAssignmentSummary();smvConversationConsole();setTimeout(()=>smvRefreshAssignmentGeo(),0);},80);else{resetAssignmentUiState();rearmWhatsAppAssignment();}}).observe(m,{attributes:true,attributeFilter:['hidden']});document.addEventListener('click',e=>{const remove=e.target.closest?.('.smv-chip-remove');if(remove){smvSelectionTouched=true;const chip=remove.closest('.smv-venue-chip'),id=String(chip?.dataset.venueId||'');selectedNow.delete(id);const cb=[...document.querySelectorAll('#venueAssignmentList .venue-assignment-checkbox')].find(x=>String(x.value)===id);if(cb&&!cb.disabled)cb.checked=false;renderAssignmentSummary();smvConversationConsole();return;}if(e.target.closest?.('.venue-assign-btn,#assignAnotherVenueBtn'))setTimeout(fillMessage,150);});setInterval(()=>{refreshCards();const assignmentOpen=!!(document.getElementById('venueAssignmentModal')&&!document.getElementById('venueAssignmentModal').hidden);const leadOpen=!!(document.getElementById('leadModal')&&!document.getElementById('leadModal').hidden);if(assignmentOpen)fillMessage();if(leadOpen)refreshVenueAssistant();if(assignmentOpen){try{smvConversationConsole();}catch(_){}}},5000);setInterval(()=>{const queue=document.getElementById('smvPreparationQueue');if(queue?.open)refreshPreparationQueue();},30000);}
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',()=>setTimeout(boot,700));else setTimeout(boot,700);setTimeout(boot,1800);const bootRetry=setInterval(()=>{boot();if(installed)clearInterval(bootRetry);},500);setTimeout(()=>clearInterval(bootRetry),15000);
 window.addEventListener('focus',()=>{installWhatsAppAssignment(false);rearmWhatsAppAssignment();});
 window.addEventListener('pageshow',()=>{installWhatsAppAssignment(false);rearmWhatsAppAssignment();});
 document.addEventListener('visibilitychange',()=>{if(!document.hidden){installWhatsAppAssignment(false);rearmWhatsAppAssignment();}});
})();

(function draft(){
 if(document.body?.classList.contains('employee-page'))return;
 const key='smvVenueDraftV1',by=id=>document.getElementById(id);
 const modal=by('venueModal'),form=by('venueForm'),bar=by('smvRestore');
 if(!modal||!form||!bar)return;
 const isNew=()=>!modal.hidden&&!by('venueId').value&&!modal.classList.contains('venue-readonly-mode');
 const fields=()=>Array.from(form.querySelectorAll('input[id],select[id],textarea[id]')).filter(f=>f.type!=='file'&&f.type!=='hidden'&&f.id.startsWith('venue')||f.id.startsWith('smvArea'));
 const selected=selector=>Array.from(form.querySelectorAll(selector+' input:checked'),el=>el.value);
 function get(){
   try{
     const r=JSON.parse(localStorage.getItem(key));
     return r&&!r.venueId&&r.venueName?.trim()?r:null;
   }catch{return null;}
 }
 let dirty=false,timer;
 function save(){
   if(!dirty||!isNew()||!by('venueName').value.trim()||form.getAttribute('aria-busy')==='true')return;
   const row={};
   for(const f of fields())row[f.id]=f.type==='checkbox'?f.checked:f.value;
   row.smvSpaces=window.SMVSpaceEditor?.collect();
   row.smvEvents=selected('#venueEventTypes');
   row.smvChecks=selected('#venueOptionalFeatures');
   row.venueDescription=window.SMVVenueDescription?.getHtml?.()||row.venueDescription;
   try{localStorage.setItem(key,JSON.stringify(row));}catch{}
 }
 function touch(){
   if(!isNew())return;
   dirty=true;
   bar.hidden=true;
   clearTimeout(timer);
   timer=setTimeout(save,350);
 }
 function discard(){
   dirty=false;
   clearTimeout(timer);
   bar.hidden=true;
   try{localStorage.removeItem(key);}catch{}
 }
 by('smvDiscardDraft').onclick=discard;
 by('smvRestoreDraft').onclick=()=>{
   const row=get();
   if(!row||!isNew()||dirty)return;
   form.dataset.smvCreateMode='edited';
   for(const field of fields()){
     if(!Object.prototype.hasOwnProperty.call(row,field.id))continue;
     if(['venueStatus','venueVerification','venuePublicListing','venueFeatured'].includes(field.id))continue;
     if(field.type==='checkbox')field.checked=!!row[field.id];
     else field.value=row[field.id];
   }
   window.SMVVenueDescription?.setValue?.(row.venueDescription||'');
   if(Array.isArray(row.smvEvents))renderVenueEventTypes(row.smvEvents);
   if(Array.isArray(row.smvChecks))setVenueOptionalFeatures(row.smvChecks);
   window.SMVSpaceEditor?.reset({public_profile_details:row.smvSpaces});
   by('venueRooms').dispatchEvent(new Event('change',{bubbles:true}));
   touch();
 };
 form.addEventListener('input',touch);
 form.addEventListener('change',touch);
 form.addEventListener('click',e=>{if(e.target.closest('[data-add-space],.vp-remove,#smvUndoSpace'))touch();});
 document.addEventListener('smv:venue-saved',()=>{if(form.dataset.smvSavingVenueId==='new')discard();});
 new MutationObserver(()=>{
   clearTimeout(timer);
   dirty=false;
   bar.hidden=!isNew()||!get();
 }).observe(modal,{attributes:true,attributeFilter:['hidden']});
 document.addEventListener('click',e=>{if(!modal.hidden&&e.target===modal){e.preventDefault();e.stopImmediatePropagation();}},true);
 document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!modal.hidden){e.preventDefault();e.stopImmediatePropagation();}},true);
 window.addEventListener('beforeunload',save);
})();
