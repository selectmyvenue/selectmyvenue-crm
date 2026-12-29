'use strict';
(async()=>{
 const {client,el,esc,date,day,toast}=SMV;
 try{client.rest.headers['X-Client-Info']='smv-employee-crm';}catch(_){}
 const statuses=['new','contacted','follow-up','detail-shared','interested','qualified','site-visit','not-pick','booked','converted','closed','lost','not-interested'];
 const outcomes=['Not Connected','Connected','Not Picked','Busy','Switched Off','Wrong Number','Call Back'];
 const label=s=>s==='converted'?'Call Back':s==='follow-up'?'Follow-up':s.split('-').map(w=>w[0]?.toUpperCase()+w.slice(1)).join(' ');
 const locations=['','Delhi','Delhi NCR','Gurgaon','Noida','Greater Noida','Faridabad','Ghaziabad'];
 const events=['','Wedding','Engagement','Birthday','Anniversary','Corporate Event','Reception','Roka Ceremony','Pre-Wedding','Sagai / Ring Ceremony','Mehndi / Haldi','Cocktail','Baby Shower','Party','Other'];
 const venueTypes=['','Banquet Hall','Farmhouse','Hotel','Resort','Lawn','Party Hall','Restaurant'];
 const sources=['','Website','WhatsApp','Phone Call','Google Search','Instagram','Facebook','Referral','Direct Enquiry','Venue Partner','Email','Advertisement','Other'];
 const food=["","Veg","Non-Veg","Both","Lunch [Veg]","Lunch + IMFL [Veg]","Lunch + FL [Veg]","Lunch [Non-Veg]","Lunch + IMFL [Non-Veg]","Lunch + FL [Non-Veg]","Dinner [Veg]","Dinner + IMFL [Veg]","Dinner + FL [Veg]","Dinner [Non-Veg]","Dinner + IMFL [Non-Veg]","Dinner + FL [Non-Veg]","High Tea [Veg]","High Tea [Non-Veg]","Kitty Party [Veg]","Kitty Party [Veg + IMFL]","Kitty Party [Non-Veg]","Kitty Party [Non-Veg + IMFL]","Kids Birthday Party Lunch [Veg]","Kids Birthday Party Lunch [Non-Veg]","Kids Birthday Party Dinner [Veg]","Kids Birthday Party Dinner [Non-Veg]"];
 const choices={source:sources,occasion:events,location:locations,food_preference:food,status:statuses};
 const fields=[
  ['customer_name','Customer name','text'],['mobile','Mobile','tel'],['email','Email','email'],['source','Lead source','text'],
  ['preferred_city','City / region',locations],['preferred_area','Venue / area','text'],['location','Location',locations],['occasion','Event type',events],['venue_type_preference','Venue type',venueTypes],
  ['event_date','Event date','date'],['guests','Guests','number'],['budget_per_person','Budget per person (₹)','number'],['rooms_required','Rooms required','number'],['food_preference','Food preference',food],
  ['parking_required','Parking required','boolean'],['outdoor_preferred','Outdoor preferred','boolean'],['indoor_preferred','Indoor preferred','boolean'],
  ['call_outcome','Call status',outcomes],['status','Lead status',statuses],['priority','Priority',['low','normal','high','urgent']],['follow_up_at','Follow-up (India time)','datetime-local'],['site_visit_at','Visit date (India time)','datetime-local'],
  ['lost_reason','Lost reason','text'],['lost_reason_other','Other lost reason','text'],['requirements','Customer requirements','textarea'],['internal_notes','Comment','textarea']
 ];
 const body=el('leadsBody'), team=window.SMVTeam;
 const pageSize=50, expanded=new Set(), pending=new Map();
 const names=Object.fromEntries(fields.map(([key,title])=>[key,title]));
 const headers=Array.from(document.querySelectorAll('.leads-table th'),t=>t.textContent.trim());
 let rows=[],counts={},page=0,total=0,selected=null,commentRow=null,currentId='',profile=null,channel=null;
 let sequence=0,session=0,timer,refreshTimer,reconnectTimer,activeQuickFilter='all',deferred=false;
 const indiaLocal=s=>s?new Date(new Date(s).getTime()+330*60000).toISOString().slice(0,16):'';
 const display=(key,value)=>value?(key==='status'?label(value):value):(key==='food_preference'?'Any':'—');
 const marker=s=>String(s||'').startsWith('__SMV_STATUS_NOT_PICK__');
 const note=r=>String(r.internal_notes||(!r.vendor_meta_id&&r.contact_remark)||'').trim();
 const rowFor=target=>rows.find(r=>String(r.id)===target.closest('tr')?.dataset.id);
 const isEditing=()=>pending.size>0||body.querySelector('.emp-inline-editor')||
     body.contains(document.activeElement)&&document.activeElement.tagName==='SELECT';
 function options(key,list,value){
   const current=String(value??'');
   const values=list.includes(current)?list:[current,...list];
   return values.map(v=>'<option value="'+esc(v)+'"'+(v===current?' selected':'')+'>'+esc(display(key,v))+'</option>').join('');
 }
 statuses.forEach(s=>el('filterStatus').add(new Option(label(s),s)));
 el('leadFields').innerHTML=fields.map(([key,title,type])=>`<label class="${type==='textarea'||type==='boolean'?'wide':''}">${esc(title)}${Array.isArray(type)?`<select id="field_${key}">${type.map(v=>`<option value="${esc(String(v))}">${esc(display(key,v))}</option>`).join('')}</select>`:type==='textarea'?`<textarea id="field_${key}" maxlength="10000" rows="3"></textarea>`:type==='boolean'?`<select id="field_${key}"><option value="false">No</option><option value="true">Yes</option></select>`:`<input id="field_${key}" type="${type}" ${type==='number'?'min="0" step="'+(key==='budget_per_person'?'0.01':'1')+'"':''} ${key==='customer_name'?'required minlength="2" maxlength="120"':''}>`}</label>`).join('');

 function onDate(q,key,d){
   return q.gte(key,d+'T00:00:00+05:30').lte(key,d+'T23:59:59.999999+05:30');
 }
 function query(){
   const queue=el('workQueue').value;
   let q=activeQuickFilter==='assigned'?client.rpc('smv_employee_assigned_leads',{},{count:'exact',get:true}):
     client.from('customer_enquiries').select('*',{count:'exact'});
   if(el('filterStatus').value)q=q.eq('status',el('filterStatus').value);
   if(['new','interested','follow-up'].includes(activeQuickFilter))q=q.eq('status',activeQuickFilter);
   if(activeQuickFilter==='call-back')q=q.or('call_outcome.eq.Call Back,status.eq.converted');
   if(activeQuickFilter==='not-pick')q=q.or('status.eq.not-pick,call_outcome.eq.Not Picked');
   if(queue==='mine')q=q.eq('assigned_to',currentId);
   if(queue==='vendors')q=q.not('vendor_meta_id','is',null);
   if(queue&&queue!=='mine'&&queue!=='vendors')q=q.not('status','in','(booked,closed,lost,not-interested)');
   if(queue==='today')q=onDate(q,'follow_up_at',day(new Date()));
   if(queue==='overdue')q=q.lt('follow_up_at',new Date().toISOString());
   if(queue==='unscheduled')q=q.is('follow_up_at',null);
   if(queue==='unassigned')q=q.is('assigned_to',null);
   if(queue==='priority')q=q.in('priority',['urgent','high']);
   const search=el('search').value.replace(/[^\p{L}\p{M}\p{N}\s+@.-]/gu,'').trim();
   if(search){
     const keys=['customer_name','mobile','preferred_area','location','occasion','source','internal_notes','requirements'];
     const terms=keys.map(k=>k+'.ilike.%'+search+'%');
     const digits=search.replace(/\D/g,'');
     if(/^[+\d\s.-]+$/.test(search)&&digits.length>=10)terms.push('mobile.ilike.%'+digits.slice(-10)+'%');
     q=q.or(terms.join(','));
   }
   const from=el('createdFrom').value,to=el('createdTo').value;
   if(from&&to&&from>to)throw Error('Created from must be on or before Created to.');
   if(from)q=q.gte('created_at',from+'T00:00:00+05:30');
   if(to)q=q.lte('created_at',to+'T23:59:59.999999+05:30');
   if(el('visitDate').value)q=onDate(q,'site_visit_at',el('visitDate').value);
   if(el('followDate').value)q=onDate(q,'follow_up_at',el('followDate').value);
   if(['today','overdue'].includes(queue))q=q.order('follow_up_at',{ascending:true});
   return q.order('created_at',{ascending:false}).order('id',{ascending:false}).range(page*pageSize,(page+1)*pageSize-1);
 }

 // Show full, wrapped values while keeping native select, keyboard and touch behaviour.
 function dropdown(r,key){
   return '<div class="picker" data-kind="'+key+'" data-value="'+esc(r[key])+'">'+
     '<span aria-hidden="true">'+esc(display(key,r[key]))+'</span>'+
     '<select aria-label="'+esc(names[key])+'" data-field="'+key+'">'+options(key,choices[key],r[key])+'</select></div>';
 }
 function inline(r,key){
   let value=r[key]??'';
   if(key==='event_date')value=date(value);
   if(key==='budget_per_person'&&value!=='')value='₹'+Number(value).toLocaleString('en-IN');
   return '<button type="button" class="inline" data-field="'+key+'" aria-label="Edit '+esc(names[key])+'" title="Edit '+esc(names[key])+'">'+esc(value===''?'—':value)+'</button>';
 }
 function comments(r){
   const button=(action,icon,title)=>'<button type="button" data-comment="'+action+'" title="'+title+'" aria-label="'+title+'">'+icon+'</button>';
   return '<div class="comment-tools">'+(note(r)?'<b aria-label="Comment saved">Y</b>'+
     button('view','◉','View comment')+button('edit','✎','Edit comment'):button('edit','＋','Add comment'))+'</div>';
 }
 function assignment(r){
   if(r.vendor_meta_id)return '<a href="https://selectmyvenue.com/vendor-plans.html" target="_blank" rel="noopener noreferrer">Plans</a>';
   return team?.action(r,counts[r.id])||'<span class="assign-limit">Restricted</span>';
 }
 function renderRow(r){
   const id=esc(r.id),open=expanded.has(id);
   const number=String(r.mobile||'').replace(/[^0-9]/g,'');
   const wa=number.length===10?'91'+number:number;
   const phone=number?'<a href="tel:'+esc(String(r.mobile).replace(/[^\d+]/g,''))+'">'+esc(r.mobile)+'</a>'+
     (wa.length>=10&&wa.length<=15?'<a class="phone-only wa" href="https://wa.me/'+wa+'" target="_blank" rel="noopener noreferrer">WhatsApp</a>':''):'—';
   const cells=[
     '<strong class="lead-name">'+esc(r.customer_name||'Unknown customer')+'</strong>'+
       '<button type="button" class="phone-only expand" data-action="expand" aria-expanded="'+open+'">'+(open?'Less':'More')+'</button>',
     phone,esc(date(r.created_at,true)),inline(r,'preferred_area'),r.vendor_meta_id?'<strong>Vendor lead</strong>':dropdown(r,'source'),r.vendor_meta_id?'Registration':dropdown(r,'occasion'),
     inline(r,'event_date'),inline(r,'guests'),inline(r,'budget_per_person'),dropdown(r,'food_preference'),
     dropdown(r,'location'),dropdown(r,'status'),comments(r),
     '<button type="button" class="details" data-action="details">Details</button>',assignment(r)
   ];
   return '<tr data-id="'+id+'" class="'+(open?'expanded':'')+'">'+
     cells.map((html,i)=>'<td data-label="'+esc(headers[i])+'">'+html+'</td>').join('')+'</tr>';
 }
 function showQuickFilter(){
   document.querySelectorAll('#employeeFilterCards [data-quick-filter]').forEach(card=>{
     const active=card.dataset.quickFilter===activeQuickFilter;
     card.classList.toggle('active',active);
     card.setAttribute('aria-pressed',String(active));
   });
 }
 async function stats(){
   const actor=currentId;
   const result=await team?.refresh(actor);
   if(!actor||actor!==currentId)return;
   if((!result||result.scope==='none')&&activeQuickFilter==='assigned')activeQuickFilter='all';
   const ids={all:'totalCount',new:'newCount',interested:'interestedCount','call-back':'callBackCount','follow-up':'followUpCount','not-pick':'notPickCount',assigned:'assignedCount'};
   for(const [key,id] of Object.entries(ids))el(id).textContent=result?.[key]??'—';
   showQuickFilter();
   // A permission change must apply even while a different cell is being edited.
   for(const tr of body.querySelectorAll('tr[data-id]')){
     const row=rowFor(tr);
     if(row&&!tr.lastElementChild.querySelector('button:disabled'))tr.lastElementChild.innerHTML=assignment(row);
   }
 }
 function empty(text){
   body.innerHTML='<tr><td colspan="15" class="empty">'+esc(text)+'</td></tr>';
 }
 async function load(){
   if(!profile)return;
   if(isEditing()){deferred=true;return;}
   deferred=false;
   const seq=++sequence;
   el('refresh').disabled=true;
   try{
     const {data,error,count}=await query();
     if(seq!==sequence)return;
     if(error)throw error;
     const next=data||[],size=count??next.length;
     if(page>0&&page*pageSize>=size){page=Math.max(0,Math.ceil(size/pageSize)-1);return load();}
     let badges={};
     try{badges=await team?.counts(next)||{};}catch{toast('Venue counts unavailable. Refresh to retry.');}
     if(seq!==sequence)return;
     if(isEditing()){deferred=true;return;}
     counts=badges;rows=next;total=size;
     el('resultCount').textContent=total.toLocaleString('en-IN')+' '+(total===1?'result':'results');
     if(rows.length)body.innerHTML=rows.map(renderRow).join('');
     else empty('No enquiries match. Clear the filters to see all enquiries.');
     el('pageInfo').textContent=total?'Showing '+(page*pageSize+1)+'–'+Math.min((page+1)*pageSize,total)+' of '+total:'No results';
     el('previous').disabled=page===0;
     el('next').disabled=(page+1)*pageSize>=total;
   }catch(e){
     if(seq!==sequence)return;
     if(isEditing()){deferred=true;return;}
     rows=[];empty(e.message||'Unable to load enquiries. Refresh to retry.');
     el('resultCount').textContent='Unable to load enquiries';
     el('pageInfo').textContent='';
     el('previous').disabled=el('next').disabled=true;
   }finally{if(seq===sequence)el('refresh').disabled=false;}
 }
 async function refresh(){
   if(!profile)return;
   await stats();
   await load();
 }
 function schedule(){
   clearTimeout(refreshTimer);
   refreshTimer=setTimeout(()=>{if(profile&&!document.hidden)refresh();},380);
 }
 body.addEventListener('focusout',()=>{if(deferred)schedule();});

 // Use the version that was displayed, never a fresh timestamp for an old edit.
 async function save(row,patch,comment='',logCall=false){
   if(patch.status&&marker(row.lost_reason_other))patch.lost_reason_other=null;
   const {data,error}=await client.rpc('smv_employee_save_lead',{
     p_id:row.id,p_expected_updated_at:row.updated_at,p_patch:patch,p_comment:comment,p_log_call:logCall
   });
   if(error)throw error;
   const saved=Array.isArray(data)?data[0]:data;
   if(!saved||String(saved.id)!==String(row.id))throw Error('Save not confirmed. Refresh before retrying.');
   return saved;
 }
 function paint(select){
   const picker=select.parentElement;
   picker.dataset.value=select.value;
   picker.firstElementChild.textContent=display(select.dataset.field,select.value);
 }
 function saveCell(row,control,value){
   const key=control.dataset.field,tr=control.closest('tr'),actor=currentId;
   const select=control.tagName==='SELECT';
   if(select)paint(control);
   if(!pending.has(row.id)&&String(value??'')===String(row[key]??'')){
     if(!select)control.outerHTML=inline(row,key);
     if(deferred)schedule();
     return;
   }
   // Invalidate an older fetch even if it resolves after this write has finished.
   ++sequence;el('refresh').disabled=false;deferred=true;
   const prior=pending.get(row.id);
   const task=(async()=>{
     if(prior)await prior;
     if(actor!==currentId||!profile||!tr.isConnected)return;
     try{
       if(String(value??'')!==String(row[key]??'')){
         tr.setAttribute('aria-busy','true');
         const updated=await save(row,{[key]:value});
         if(actor!==currentId||!tr.isConnected)return;
         Object.assign(row,updated);
         tr.lastElementChild.innerHTML=assignment(row);
         toast(names[key]+' saved');
         deferred=true;
       }
     }catch(error){
       if(actor===currentId){
         toast(error.code==='40001'?'Another user changed this enquiry. Refresh and review it before retrying.':error.message||'Change not saved. Refresh and retry.');
         deferred=true;
       }
     }finally{
       tr.removeAttribute('aria-busy');
       if(select){
         control.value=row[key]??'';
         paint(control);
       }else if(control.isConnected)control.outerHTML=inline(row,key);
     }
   })();
   pending.set(row.id,task);
   task.finally(()=>{
     if(pending.get(row.id)===task)pending.delete(row.id);
     if(deferred)schedule();
   });
 }
 function editCell(button,row){
   const key=button.dataset.field,input=document.createElement('input');
   input.className='emp-inline-editor';
   input.type=key==='event_date'?'date':key==='preferred_area'?'text':'number';
   input.dataset.field=key;
   input.setAttribute('aria-label',names[key]);
   if(input.type==='number'){input.min='0';input.step=key==='guests'?'1':'0.01';}
   input.value=row[key]??'';
   let finished=false;
   function finish(commit){
     if(finished)return;
     finished=true;
     if(!commit||!input.validity.valid){
       if(commit)toast('Enter a valid '+names[key].toLowerCase()+'.');
       input.replaceWith(button);
       if(deferred)schedule();
       return;
     }
     const raw=input.value.trim();
     const value=raw===''?null:input.type==='number'?Number(raw):raw;
     input.readOnly=true;
     saveCell(row,input,value);
   }
   input.onkeydown=e=>{
     if(e.isComposing)return;
     if(e.key==='Enter'||e.key==='Escape'){e.preventDefault();finish(e.key==='Enter');}
   };
   input.onblur=()=>finish(true);
   button.replaceWith(input);
   input.focus();
   if(input.type!=='date')input.select();
   else try{input.showPicker?.();}catch{}
 }
 body.addEventListener('change',event=>{
   const control=event.target.closest('select[data-field]');
   if(!control||!Object.hasOwn(choices,control.dataset.field))return;
   const row=rowFor(control);
   if(row)saveCell(row,control,control.value||(control.dataset.field==='food_preference'?null:''));
 });
 // Only buttons dispatch actions. Neither the row nor select/options open a customer.
 body.addEventListener('click',async event=>{
   const button=event.target.closest('button');
   if(!button||button.disabled)return;
   const row=rowFor(button);
   if(!row)return;
   const {action,field,comment,match}=button.dataset;
   if(action==='expand'){
     const open=button.closest('tr').classList.toggle('expanded');
     if(open)expanded.add(String(row.id));else expanded.delete(String(row.id));
     button.textContent=open?'Less':'More';
     button.setAttribute('aria-expanded',String(open));
     return;
   }
   if(field){editCell(button,row);return;}
   button.disabled=true;
   try{
     if(pending.has(row.id))await pending.get(row.id);
     if(!profile||!button.isConnected)return;
     if(match)await team.open(match,refresh,row);
     else if(comment)openComment(row,comment);
     else if(action==='details')await openLead(row.id);
   }catch(e){toast(e.message||'Could not open the enquiry.');}
   finally{button.disabled=false;}
 });

 function openComment(row,mode){
   commentRow={...row};
   el('commentTitle').textContent=row.customer_name;
   el('commentText').value=row.internal_notes||row.contact_remark||'';
   el('commentText').readOnly=mode==='view';
   el('saveComment').disabled=false;
   el('saveComment').textContent=mode==='view'?'Edit comment':'Save comment';
   el('commentMessage').textContent='';
   el('commentDialog').showModal();
   if(mode==='edit')el('commentText').focus();
 }
 el('closeComment').onclick=()=>el('commentDialog').close();
 el('commentDialog').onclose=()=>{commentRow=null;};
 el('commentForm').onsubmit=async e=>{
   e.preventDefault();
   const row=commentRow,input=el('commentText'),button=el('saveComment');
   if(!row||button.disabled)return;
   if(input.readOnly){
     input.readOnly=false;input.focus();button.textContent='Save comment';return;
   }
   const text=input.value.trim();
   if(text===note(row)){el('commentDialog').close();return;}
   if(!text&&row.contact_remark){
     el('commentMessage').textContent='A previous call remark is on file. Enter a replacement comment.';return;
   }
   button.disabled=true;
   try{
     await save(row,{internal_notes:text||null});
     if(commentRow===row){el('commentDialog').close();toast('Comment saved');}
     await load();
   }catch(err){if(commentRow===row)el('commentMessage').textContent=err.message||'Unable to save comment.';}
   finally{button.disabled=false;}
 };
 async function openLead(id){
  const actor=currentId;
  const {data,error}=await client.from('customer_enquiries').select('*').eq('id',id).single();if(!actor||actor!==currentId||el('leadDialog').open)return;if(error||!data){toast(error?.message||'Enquiry unavailable.');return;}
  const vendor=Boolean(data.vendor_meta_id);
  el('leadDialog').dataset.kind=vendor?'vendor':'enquiry';
  const info=el('leadDialog').querySelector('[data-vendor-intake]');
  info.hidden=!vendor;
  info.querySelector('[data-vendor-ref]').textContent=vendor?'SMV-'+data.id:'';
  info.querySelector('[data-vendor-answers]').textContent=vendor?data.requirements||'':'';
  for(const key of ['source','occasion'])el('field_'+key).disabled=vendor;
  selected=data;el('leadDialog').querySelector('details').open=false;el('latestComment').textContent=note(data)?'Latest comment · '+note(data):'';el('leadTitle').textContent=data.customer_name;el('saveMessage').textContent='';el('conflictNotice').hidden=true;el('saveLead').disabled=false;el('newComment').value='';el('logCall').checked=false;
  for(const [key,,type] of fields){
   const control=el('field_'+key);let value=type==='datetime-local'?indiaLocal(data[key]):data[key]??'';
   if(key==='lost_reason_other'&&marker(value))value='';
   if(type==='boolean') value=String(Boolean(data[key]));
   if(Array.isArray(type))control.innerHTML=options(key,type,value);
   control.value=String(value);
  }
  el('history').textContent='Loading…';el('leadDialog').showModal();el('leadDialog').scrollTop=0;
  const {data:history,error:historyError}=await client.from('crm_activity_log').select('description,created_at,old_value,new_value').eq('lead_id',id).order('created_at',{ascending:false}).limit(30);
  if(String(selected?.id)!==String(id))return;
  el('history').innerHTML=historyError?'Unable to load activity.':history?.length?history.map(h=>`<div class="history-item"><small>${date(h.created_at,true)}</small>${esc(h.description)}${h.new_value?`<details><summary>Changed fields</summary><pre>${esc(h.new_value)}</pre></details>`:''}</div>`).join(''):'No activity recorded by you yet.';
 }
 el('leadForm').onsubmit=async e=>{
  e.preventDefault();if(!selected||el('saveLead').disabled)return;el('saveLead').disabled=true;el('saveMessage').textContent='Saving…';
  const patch={};
  for(const [key,,type] of fields){
   const value=el('field_'+key).value;
   const parsed=type==='number'?(value===''?null:Number(value)):type==='datetime-local'?(value?new Date(value+':00+05:30').toISOString():null):type==='boolean'?(value==='true'):(value||(['location','occasion','source'].includes(key)?'':null));
   const original=key==='lost_reason_other'&&marker(selected[key])?'':selected[key]??null;
   if(type==='datetime-local'?indiaLocal(original)!==value:type==='boolean'?Boolean(original)!==parsed:String(original??'')!==String(parsed??''))patch[key]=parsed;
  }
  const row=selected,comment=el('newComment').value.trim(),logCall=el('logCall').checked;
  try{
    if(comment&&Object.hasOwn(patch,'internal_notes'))throw Error('Update either the current comment or the new call comment in one save.');
    if(Object.keys(patch).length||comment||logCall){
      await save(row,patch,comment,logCall);
      if(selected===row)toast('Enquiry saved');
    }
    if(selected===row){el('leadDialog').close();selected=null;}
    await refresh();
  }catch(err){
    if(selected!==row)return;
    el('saveMessage').textContent=err.message||'Unable to save.';
    el('conflictNotice').hidden=err.code!=='40001';
    el('saveLead').disabled=false;
  }
 };
 const close=()=>{el('leadDialog').close();selected=null;};el('closeLead').onclick=close;el('cancelLead').onclick=close;el('leadDialog').addEventListener('close',()=>selected=null);

 el('toggleFilters').onclick=()=>{
   const visible=el('filters').classList.toggle('expanded');
   el('toggleFilters').setAttribute('aria-expanded',String(visible));
   el('toggleFilters').textContent=visible?'Hide filters':'Filters';
 };
 function filter(){
   clearTimeout(timer);page=0;expanded.clear();
   document.querySelector('.table-wrap').scrollTop=0;
   const applied=Array.from(el('filters').querySelectorAll('select,input[type=date]')).filter(c=>c.value).length;
   el('toggleFilters').dataset.count=applied||'';
   showQuickFilter();load();
 }
 el('filters').onsubmit=e=>{e.preventDefault();filter();};
 el('filters').oninput=e=>{
   if(e.target.id==='filterStatus')activeQuickFilter='all';
   clearTimeout(timer);timer=setTimeout(filter,e.target.id==='search'?280:0);
 };
 document.querySelectorAll('#employeeFilterCards [data-quick-filter]').forEach(card=>{
   card.onclick=()=>{activeQuickFilter=card.dataset.quickFilter;el('filterStatus').value='';filter();};
 });
 el('clearFilters').onclick=()=>{el('filters').reset();activeQuickFilter='all';filter();};
 function turn(delta){page+=delta;expanded.clear();document.querySelector('.table-wrap').scrollTop=0;load();}
 el('previous').onclick=()=>turn(-1);
 el('next').onclick=()=>turn(1);
 el('refresh').onclick=refresh;

 function resetView(){
   ++session;++sequence;
   team?.reset();currentId='';profile=null;rows=[];counts={};selected=null;commentRow=null;
   page=0;activeQuickFilter='all';deferred=false;expanded.clear();pending.clear();
   el('workspace').hidden=el('accountActions').hidden=true;
   el('toggleFilters').dataset.count='';
   el('filters').classList.remove('expanded');
   el('toggleFilters').setAttribute('aria-expanded','false');el('toggleFilters').textContent='Filters';
   el('loginPanel').hidden=false;
   document.querySelectorAll('dialog[open]').forEach(d=>d.close());
   body.replaceChildren();el('history').replaceChildren();
   el('leadFields').querySelectorAll('select').forEach(c=>c.replaceChildren());
   el('leadForm').reset();el('commentForm').reset();el('passwordForm').reset();el('filters').reset();
   ['leadTitle','commentTitle','latestComment','message','welcome','loginMessage'].forEach(id=>el(id).textContent='');
   clearTimeout(timer);clearTimeout(refreshTimer);clearTimeout(reconnectTimer);
   if(channel){const old=channel;channel=null;client.removeChannel(old);}
 }
 async function start(){
   const turn=++session;
   const {data:{user},error}=await client.auth.getUser();
   if(turn!==session)return;
   if(error||!user){resetView();return;}
   const {data,error:pError}=await client.from('staff_profiles').select('full_name,role,is_active').eq('user_id',user.id).single();
   if(turn!==session)return;
   if(pError||!data?.is_active||!['agent','admin'].includes(data.role)){
     resetView();await client.auth.signOut();el('loginMessage').textContent='Employee access is inactive or unavailable. Contact your administrator.';return;
   }
   currentId=user.id;profile=data;
   await stats();if(turn!==session)return;
   el('welcome').textContent=data.full_name||'Select My Venue';
   el('loginPanel').hidden=true;el('workspace').hidden=false;el('accountActions').hidden=false;
   el('loginPassword').value='';
   if(channel)client.removeChannel(channel);
   await client.realtime.setAuth((await client.auth.getSession()).data.session?.access_token);
   if(turn!==session)return;
   channel=client.channel('employee-leads').on('postgres_changes',{event:'*',schema:'public',table:'customer_enquiries'},payload=>{
     if(turn!==session)return;
     if(payload.eventType==='INSERT'&&payload.new?.vendor_meta_id)toast('New vendor lead · Open Vendor Leads in Work queue');
     const id=String(payload.new?.id||payload.old?.id);
     if(selected&&String(selected.id)===id)el('conflictNotice').hidden=false;
     if(commentRow&&String(commentRow.id)===id)el('commentMessage').textContent='Enquiry changed. Reopen before saving.';
     schedule();
   }).subscribe(status=>{
     if(turn!==session)return;
     clearTimeout(reconnectTimer);
     if(status==='SUBSCRIBED'){el('syncState').textContent='● Live updates';schedule();}
     else if(['CHANNEL_ERROR','TIMED_OUT','CLOSED'].includes(status)){
       el('syncState').textContent='Periodic refresh active';
       reconnectTimer=setTimeout(()=>{if(profile&&!document.hidden&&navigator.onLine)start();},10000);
     }else el('syncState').textContent='Connecting…';
   });
   await load();
 }
 el('loginForm').onsubmit=async e=>{e.preventDefault();const b=e.target.querySelector('button');b.disabled=true;el('loginMessage').textContent='Signing in…';try{const {error}=await client.auth.signInWithPassword({email:el('loginEmail').value.trim(),password:el('loginPassword').value});if(error)throw error;await start();}catch(e){el('loginMessage').textContent=e.message;}finally{b.disabled=false;}};
 el('logout').onclick=async()=>{await client.auth.signOut();resetView();};
 el('passwordButton').onclick=()=>{el('passwordForm').reset();el('passwordMessage').textContent='';el('passwordDialog').showModal();};el('closePassword').onclick=()=>el('passwordDialog').close();
 el('passwordForm').onsubmit=async e=>{e.preventDefault();if(el('newPassword').value!==el('confirmPassword').value){el('passwordMessage').textContent='Passwords do not match';return;}const b=e.target.querySelector('[type=submit]');b.disabled=true;const {error}=await client.auth.updateUser({password:el('newPassword').value});b.disabled=false;if(error)el('passwordMessage').textContent=error.message;else{el('passwordDialog').close();e.target.reset();toast('Password updated');}};
 client.auth.onAuthStateChange(event=>{if(event==='SIGNED_OUT')resetView();});

 async function checkAccess(){
   if(!profile||document.hidden)return;
   const turn=session;
   try{
     const {data,error}=await client.rpc('is_crm_staff');
     if(turn!==session)return;
     if(error)throw error;
     if(data!==true){resetView();await client.auth.signOut();el('loginMessage').textContent='Access ended. Contact your administrator.';return;}
     await refresh();
   }catch{if(turn===session)el('syncState').textContent='Reconnect to refresh';}
 }
 setInterval(checkAccess,30000);
 document.addEventListener('visibilitychange',checkAccess);
 window.addEventListener('online',checkAccess);
 window.addEventListener('offline',()=>{el('syncState').textContent='Offline';});
 await start();
})();

