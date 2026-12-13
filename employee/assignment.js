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
   return status;
 }
 function allowed(row){
   return userId&&status&&(status.scope==='all'||(status.scope==='own'&&row.assigned_to===userId));
 }
 function action(row,count=0){
   if(!allowed(row))return '<span class="assign-limit" title="Venue assignment is unavailable for this enquiry">Restricted</span>';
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
 async function open(id,onSaved){
   if(opening||dialog?.open)return;
   opening=true;
   const actor=userId;
   try{
     const {lead,venues,version}=await rpc('matches',{lead:id});
     if(!actor||actor!==userId||!allowed(lead))return;
     const ranked=engine.rank(lead,venues),selected=new Map(),d=document.createElement('dialog');
     const spec=engine.requirements(lead),missing=engine.criticalMissing(lead);
     const types=[...new Set(venues.map(v=>v.venue_type).filter(Boolean))].sort();
     d.setAttribute('aria-label','Smart Venue Matches');
     d.className='smv-desk';dialog=d;
     const brief=[lead.event_date,spec.occasion,spec.location,spec.guests?spec.guests+' guests':'',spec.budget?'₹'+spec.budget+'/guest':'',lead.food_preference].filter(Boolean);
     d.innerHTML='<div class="desk-head"><div><small>SMART VENUE MATCHES · #'+esc(lead.id)+'</small><h2>'+esc(lead.customer_name)+'</h2></div><button type="button" class="desk-close">Close</button></div>'+
       '<p>'+esc(brief.join(' · '))+(missing.length?'<br>Check with customer · '+esc(missing.join(', ')):'')+'</p>'+
       '<div class="desk-filters"><input type="search" aria-label="Search venues" placeholder="Find a venue, locality or city"><select aria-label="Match group"><option value="new">New options</option><option value="strong">Strong matches</option><option value="possible">Possible</option><option value="previous">Previously assigned</option><option value="excluded">Conflicts</option><option value="all">All venues</option></select>'+
       '<select aria-label="Venue type"><option value="">All types</option>'+types.map(t=>'<option>'+esc(t)+'</option>').join('')+'</select><input type="number" min="0" aria-label="Maximum starting price per guest" placeholder="Max ₹ / guest"><input type="number" min="0" aria-label="Capacity needed" placeholder="Guests"></div>'+
       '<p role="status"></p><div class="desk-scroll"></div><div class="desk-bottom"><div class="desk-picks"></div><button type="button" class="desk-approve">Review selection</button></div>';
     const [search,group,type,price,count]=d.querySelectorAll('input,select');
     const list=d.querySelector('.desk-scroll'),info=d.querySelector('[role=status]'),picks=d.querySelector('.desk-picks'),review=d.querySelector('.desk-approve');
     let saving=false;
     function draw(){
       const q=search.value.trim().toLowerCase();
       const filtered=ranked.filter(({v,m})=>{
         const tier=engine.tier(m),mode=group.value;
         return (mode==='all'||(mode==='previous'?v.prior:!v.prior&&(mode==='new'?!m.hardFail:tier===mode)))&&
           (!q||[v.venue_name,v.area,v.city,v.address].join(' ').toLowerCase().includes(q))&&
           (!type.value||type.value===v.venue_type)&&
           (!(+price.value>0)||(v.price_min_per_person>0&&v.price_min_per_person<=+price.value))&&
           (!(+count.value>0)||(v.capacity_max>=+count.value&&(!v.capacity_min||v.capacity_min<=+count.value)));
       });
       list.innerHTML=filtered.map(({v,m})=>{
         const label=v.prior?(v.prior==='cancelled'?'Cancelled · admin review':'Already assigned'):engine.tier(m);
         const details=[v.area,v.city,v.venue_type,v.capacity_max?'Up to '+v.capacity_max:'Capacity unknown',v.price_min_per_person?'From ₹'+v.price_min_per_person:'Check price',m.distanceKm!=null?m.distanceKm.toFixed(1)+' km · '+m.distanceMode:''].filter(Boolean);
         return '<label class="desk-option"><input type="checkbox" value="'+esc(v.id)+'" '+(selected.has(v.id)?'checked ':'')+(v.prior||m.hardFail||saving?'disabled':'')+'><span>'+esc(v.venue_name)+'<small>'+esc(details.join(' · '))+'</small><small>'+esc(m.reasons.join(' · '))+'</small><small class="desk-warn">'+esc(m.warnings.join(' · '))+'</small></span><strong>'+m.score+'% · '+esc(label)+'</strong></label>';
       }).join('')||'<p>No results. Change filters or check the customer brief.</p>';
       update();
       info.textContent=filtered.length+' shown · '+selected.size+' selected · Partner CRM only. No customer WhatsApp.';
     }
     function update(){
       picks.innerHTML=[...selected].map(([id,v])=>'<button type="button" data-remove="'+esc(id)+'" aria-label="Remove '+esc(v.venue_name)+'">'+esc(v.venue_name)+' ×</button>').join('');
       review.disabled=!selected.size||saving;
       review.textContent=saving?'Assigning…':'Compare & review ('+selected.size+')';
     }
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
       update();info.textContent=selected.size+' selected · Partner CRM only. No customer WhatsApp.';
     };
     review.onclick=()=>{
       if(saving||!selected.size)return;
       const items=[...selected.values()];
       window.SMVReview(lead,items,async()=>{
         if(saving||!d.open||actor!==userId)return;
         saving=true;draw();
         try{
           const saved=await rpc('save',{lead:id,ids:items.map(v=>v.id),version,versions:Object.fromEntries(items.map(v=>[v.id,v.updated_at]))});
           d.close();toast(saved.assigned+' assigned. No customer WhatsApp sent.');
           await onSaved();
         }catch(err){
           saving=false;draw();review.disabled=true;
           info.textContent=err.message+' Close and reopen to verify before retrying.';
         }
       });
     };
     document.body.append(d);draw();d.showModal();
   }catch(e){toast(e.message);}finally{opening=false;}
 }
 window.SMVTeam=Object.freeze({refresh,reset,action,open,counts});
})();
