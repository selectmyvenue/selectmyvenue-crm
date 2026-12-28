'use strict';
(() => {
 const {client,esc,toast,day}=window.SMV;
 const engine=window.SMVMatchingEngine;
 let status=null,userId='',session=0,dialog=null,opening=false;
 async function rpc(action,input={}) {
   const {data,error}=await client.rpc('smv_team_assignment',{p_action:action,p_input:input});
   if(error)throw Error(error.message);
   return data;
 }
 function reset(){
   session++;status=null;userId='';dialog?.close();dialog=null;
   document.querySelectorAll('.smv-review[open]').forEach(d=>d.close());
 }
 async function refresh(user) {
   if(userId!==user){reset();userId=user;}
   const current=++session;
   try{
     const data=await rpc('status');
     if(current!==session)return;
     if(status&&data.scope!==status.scope){
       document.querySelectorAll('.smv-review[open]').forEach(d=>d.close());
       dialog?.close();
     }
     status=data;
   }catch(e){if(current!==session)return;reset();toast('Assignment access unavailable. Refresh to try again.');}
   const assigned=document.querySelector('[data-quick-filter="assigned"]');
   if(assigned)assigned.hidden=!status||status.scope==='none';
   const hint=document.getElementById('assignmentScope');
   if(hint)hint.textContent=!status?'Assignment access could not be checked. Refresh to retry.':status.scope==='all'?'Assignment access: all open enquiries.':status.scope==='own'?'Assignment access: enquiries assigned to you.':'Assignment access is off. Ask your administrator to enable My leads or All open leads.';
   return status;
 }
 function allowed(row){
   return userId&&status&&(status.scope==='all'||(status.scope==='own'&&row.assigned_to===userId));
 }
 function action(row,count=0){
   if(!allowed(row))return '<span class="assign-limit" title="Ask an administrator to enable assignment access for your enquiries">No access</span>';
   const badge=count>0?'<span class="assign-count" title="Venues assigned">'+Number(count)+'</span>':'';
   const reason=['closed','lost','booked','not-interested'].includes(row.status)?'Closed enquiry':
     row.call_outcome==='Wrong Number'?'Wrong number':row.event_date&&row.event_date<day(new Date())?'Past event':'';
   if(reason)return '<span class="assign-limit">'+reason+' '+badge+'</span>';
   return '<button class="smv-match-open" type="button" data-match="'+esc(row.id)+'" title="Open Smart Venue Matches"><span>+ Assign</span>'+badge+'</button>';
 }
 async function counts(rows){
   const ids=rows.filter(allowed).map(row=>row.id);
   if(!ids.length)return {};
   const {data,error}=await client.rpc('smv_employee_venue_counts',{p_ids:ids});
   if(error)throw error;
   return data||{};
 }
 async function open(id,onSaved,tableLead){
   if(opening||dialog?.open)return;
   opening=true;
   const actor=userId;
   try{
     const {lead,venues,version}=await rpc('matches',{lead:id});
     if(!actor||actor!==userId||!allowed(lead))return;
     const ranked=engine.rank(lead,venues),selected=new Map(),d=document.createElement('dialog');
     const previous=venues.filter(v=>v.prior&&v.prior!=='cancelled').map(v=>String(v.id));
     const suggested=engine.suggest(lead,venues,previous);
     const rawPhone=String(tableLead?.mobile||'').trim(),digits=rawPhone.replace(/\D/g,'');
     const customerMobile=tableLead?.updated_at===lead.updated_at&&/^[+0-9()\s.-]+$/.test(rawPhone)&&/^(91|0)?[6-9]\d{9}$/.test(digits)?'91'+digits.slice(-10):'';
     const tierNames={strong:'Best match',possible:'Possible fit',low:'Low fit',requirements:'Needs requirements',incomplete:'Incomplete data',excluded:'Conflict'};
     const spec=engine.requirements(lead),missing=engine.criticalMissing(lead);
     const types=[...new Set(venues.map(v=>v.venue_type).filter(Boolean))].sort();
     d.setAttribute('aria-label','Smart Venue Matches');
     d.className='smv-desk';dialog=d;
     const brief=[lead.event_date,spec.occasion,spec.location,spec.guests?spec.guests+' guests':'',spec.budget?'₹'+spec.budget+'/guest':'',lead.food_preference].filter(Boolean);
     d.innerHTML='<div class="desk-head"><div><small>SMART VENUE MATCHES · #'+esc(lead.id)+'</small><h2>'+esc(lead.customer_name)+'</h2></div><button type="button" class="desk-close">Close</button></div>'+
       '<p>'+esc(brief.join(' · '))+(missing.length?'<br>Check with customer · '+esc(missing.join(', ')):'')+'</p>'+
       '<div class="desk-stats" aria-label="Matching overview"><span><b>'+ranked.filter(x=>!x.v.prior&&engine.tier(x.m)==='strong').length+'</b> Best matches</span><span><b>'+previous.length+'</b> Assigned</span><span><b>'+ranked.filter(x=>x.m.hardFail&&!x.v.prior).length+'</b> Conflicts</span><span><b>'+engine.completeness(lead).percent+'%</b> Brief complete</span></div>'+
       '<div class="desk-filters"><input type="search" aria-label="Search venues" placeholder="Find a venue, locality or city"><select aria-label="Match group"><option value="new">New options</option><option value="strong">Best matches</option><option value="possible">Possible</option><option value="previous">Assigned</option><option value="excluded">Excluded / conflicts</option><option value="all">All venues</option></select>'+
       '<select aria-label="Venue type"><option value="">All types</option>'+types.map(t=>'<option>'+esc(t)+'</option>').join('')+'</select><input type="number" min="0" aria-label="Maximum starting price per guest" placeholder="Max ₹ / guest"><input type="number" min="0" aria-label="Capacity needed" placeholder="Guests"></div>'+
       '<p class="desk-explanation">Fit uses the same evidence-based Smart Match engine as Master CRM. A score is not an availability confirmation. '+(suggested.length?'<button type="button" data-suggest>Use '+suggested.length+' suggested '+(suggested.length===1?'venue':'venues')+'</button>':'')+'</p><p role="status"></p><div class="desk-scroll"></div><div class="desk-bottom"><div class="desk-selection"><b>Selected now</b><div class="desk-picks"></div></div><button type="button" class="desk-approve">Review selection</button></div>';
     const [search,group,type,price,count]=d.querySelectorAll('input,select');
     const list=d.querySelector('.desk-scroll'),info=d.querySelector('[role=status]'),picks=d.querySelector('.desk-picks'),review=d.querySelector('.desk-approve');
     let saving=false;
     function inGroup({v,m},mode){
       if(mode==='all')return true;
       if(mode==='previous')return !!v.prior;
       if(v.prior)return false;
       return mode==='new'?!m.hardFail:engine.tier(m)===mode;
     }
     const groups=Array.from(group.options,option=>[option,option.textContent]);
     // Open the strongest available group automatically, retaining every filter and fallback.
     group.value=ranked.some(item=>inGroup(item,'strong'))?'strong':ranked.some(item=>inGroup(item,'possible'))?'possible':'new';
     function noResults(filteredBySearch){
       if(!ranked.length)return '<p>No eligible venues are available. Check listings with your administrator.</p>';
       if(filteredBySearch)return '<p>No venues match these filters. <button type="button" data-reset>Clear venue filters</button></p>';
       const conflicts=ranked.filter(item=>inGroup(item,'excluded')).length;
       const prior=ranked.filter(item=>inGroup(item,'previous')).length;
       return '<p>No venues in this group. '+
         (conflicts?'<button type="button" data-group="excluded">Review conflicts ('+conflicts+')</button> ':'')+
         (prior?'<button type="button" data-group="previous">Previously assigned ('+prior+')</button> ':'')+
         '<button type="button" data-group="all">All venues</button></p>';
     }
     list.addEventListener('click',e=>{
       const b=e.target.closest('button');
       if(!b||saving)return;
       if(b.hasAttribute('data-reset'))search.value=type.value=price.value=count.value='';
       if(b.dataset.group)group.value=b.dataset.group;
       draw();list.scrollTop=0;
     });
     function draw(){
       const q=search.value.trim().toLowerCase();
       const pool=ranked.filter(({v,m})=>{
         return (!q||[v.venue_name,v.area,v.city,v.address].join(' ').toLowerCase().includes(q))&&
           (!type.value||type.value===v.venue_type)&&
           (!(+price.value>0)||((m.packagePrice||v.price_min_per_person)>0&&(m.packagePrice||v.price_min_per_person)<=+price.value))&&
           (!(+count.value>0)||((m.effectiveCapacity||v.capacity_max)>=+count.value&&(!v.capacity_min||v.capacity_min<=+count.value)));
       });
       for(const [option,title] of groups){
         option.textContent=title+' ('+pool.filter(item=>inGroup(item,option.value)).length+')';
       }
       const filtered=pool.filter(item=>inGroup(item,group.value));
       list.innerHTML=filtered.map(({v,m})=>{
         const label=v.prior?(v.prior==='cancelled'?'Cancelled · admin review':'Already assigned'):(tierNames[engine.tier(m)]||'Review');
         const price=m.packagePrice||v.price_min_per_person,capacity=m.effectiveCapacity||v.capacity_max;
         const details=[v.area,v.city,v.venue_type,capacity?'Up to '+capacity+' guests':'Capacity unknown',price?(m.packagePrice?'Meal ₹':'From ₹')+Number(price).toLocaleString('en-IN')+'/guest':'Check price',m.distanceKm!=null?m.distanceKm.toFixed(1)+' km · '+(m.distanceMode==='road'?'road':'straight-line estimate'):'Distance not verified',m.matchedSpace?'Space: '+(m.matchedSpace.name||m.matchedSpace.kind):'', 'Date: confirm with partner'].filter(Boolean);
         return '<label class="desk-option"><input type="checkbox" value="'+esc(v.id)+'" '+(selected.has(v.id)?'checked ':'')+(v.prior||m.hardFail||saving?'disabled':'')+'><span>'+esc(v.venue_name)+'<small>'+esc(details.join(' · '))+'</small><small>'+esc(m.reasons.join(' · '))+'</small><small class="desk-warn">'+esc(m.warnings.join(' · '))+'</small></span><strong>'+m.score+'% · '+esc(label)+'<small>'+m.dataConfidence+'% data confidence</small></strong></label>';
       }).join('')||noResults(q||type.value||price.value||count.value);
       update();
       info.textContent=filtered.length+' shown · '+selected.size+' selected · Review selection before assignment.';
     }
     function update(){
       picks.innerHTML=selected.size?[...selected].map(([id,v])=>'<button type="button" data-remove="'+esc(id)+'" aria-label="Remove '+esc(v.venue_name)+'">'+esc(v.venue_name)+' ×</button>').join(''):'<span>No venues selected</span>';
       review.disabled=!selected.size||saving;
       review.textContent=saving?'Assigning…':'Compare & review ('+selected.size+')';
     }
     d.querySelector('[data-suggest]')?.addEventListener('click',()=>{
       if(saving)return;
       for(const {v,m} of ranked)if(suggested.includes(String(v.id))&&!v.prior&&!m.hardFail&&selected.size<9)selected.set(v.id,v);
       draw();
     });
     d.querySelector('.desk-close').onclick=()=>{if(!saving)d.close();};
     d.oncancel=e=>{if(saving)e.preventDefault();};
     d.onclose=()=>{if(dialog===d)dialog=null;d.remove();};
     d.querySelector('.desk-filters').oninput=()=>{draw();list.scrollTop=0;};
     picks.onclick=e=>{if(!saving&&e.target.dataset.remove){selected.delete(e.target.dataset.remove);draw();}};
     list.onchange=e=>{
       const input=e.target,item=ranked.find(({v})=>v.id===input.value);
       if(saving||!item||item.v.prior||item.m.hardFail)return;
       if(input.checked&&selected.size>=9){input.checked=false;info.textContent='Review up to 9 venues at a time.';return;}
       if(input.checked)selected.set(input.value,item.v);else selected.delete(input.value);
       update();info.textContent=selected.size+' selected · Review selection before assignment.';
     };
     review.onclick=()=>{
       if(saving||!selected.size)return;
       const items=[...selected.values()];
       window.SMVReview(lead,items,async({whatsapp=false}={})=>{
         if(saving||!d.open||actor!==userId)return;
         saving=true;draw();
         try{
           const saved=await rpc('save',{lead:id,ids:items.map(v=>v.id),version,versions:Object.fromEntries(items.map(v=>[v.id,v.updated_at]))});
           d.close();toast(saved.assigned+' assigned to partner CRM. No automatic customer WhatsApp sent.');
           await onSaved();
           if(whatsapp&&customerMobile&&actor===userId&&allowed(lead)&&saved.assigned===items.length){
             const lines=items.map((v,i)=>(i+1)+'. '+v.venue_name+' — https://selectmyvenue.com/venue.html?id='+encodeURIComponent(v.id));
             const message=['Select My Venue','Namaste!','Your event enquiry has been shared with these venue(s).','View your assigned venue(s), photos and details here:',...lines,'Please expect calls from these venues.','For assistance, call +91 83683 22256.'].join('\n');
             const draft=document.createElement('dialog');draft.className='smv-desk smv-review';draft.setAttribute('aria-label','Customer WhatsApp draft');
             draft.innerHTML='<div class="desk-head"><h2>Assignment saved</h2><button type="button" class="desk-close">Close</button></div><p>Customer +'+esc(customerMobile)+' · Confirm this is the customer’s WhatsApp number before opening. Review in WhatsApp and press Send yourself. No automatic message has been sent.</p><div class="desk-scroll"><pre class="desk-message">'+esc(message)+'</pre></div><div class="desk-bottom"><a class="desk-wa" href="https://wa.me/'+customerMobile+'?text='+encodeURIComponent(message).replace(/'/g,'%27')+'" target="_blank" rel="noopener noreferrer">Open WhatsApp draft</a></div>';
             document.body.append(draft);draft.querySelector('.desk-close').onclick=()=>draft.close();draft.addEventListener('close',()=>draft.remove(),{once:true});draft.showModal();
           }
         }catch(err){
           saving=false;draw();review.disabled=true;
           info.textContent=err.message+' Close and reopen to verify before retrying.';
         }
       },{whatsapp:!!customerMobile,mobileLast:customerMobile.slice(-4)});
     };
     document.body.append(d);draw();d.showModal();
   }catch(e){toast(e.message);}finally{opening=false;}
 }
 window.SMVTeam=Object.freeze({refresh,reset,action,open,counts});
})();

