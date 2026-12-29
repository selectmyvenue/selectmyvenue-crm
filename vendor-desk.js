'use strict';
(()=>{
 const {client,el,esc:e,date}=window.SMV;
 const base='https://uajqwyoqbbswkfiwosyw.supabase.co/functions/v1/smv-vendors?action=';
 const apiKey='sb_publishable_hfiuO4ZRn4VZmEkrN2RV-A_lZX_R3z7';
 let rows=[],requests=[],inbox=false,payments=false,uid;
 const amount=n=>'₹'+Number(n).toLocaleString('en-IN');
 const status=v=>v.review==='approved'&&v.expires_at&&Date.parse(v.expires_at)<=Date.now()?'expired':v.review;
 const tel=n=>'<a href="tel:+91'+e(n)+'">+91 '+e(n)+'</a>';
 const exit=()=>{el('desk').hidden=true;el('modal').close();location.replace('login.html')};
 async function api(action,b={}){
   const {data:{session}}=await client.auth.getSession();
   if(!session||uid&&uid!==session.user.id){exit();throw Error('Please sign in.')}
   uid=session.user.id;
   const r=await fetch(base+action,{method:'POST',cache:'no-store',headers:{apikey:apiKey,'Content-Type':'application/json',Authorization:'Bearer '+session.access_token},body:JSON.stringify(b)});
   const x=await r.json();
   if(!r.ok)throw Error(x.error||'Please retry.');
   return x;
 }
 el('upi').onsubmit=async event=>{
   event.preventDefault();
   const f=event.target,btn=f.querySelector('button'),b=Object.fromEntries(new FormData(f));
   if(!confirm(b.upi?'Set '+b.upi+' for '+b.payee+' on vendor checkouts?':'Disable UPI instructions?'))return;
   btn.disabled=true;
   try{await api('upiSettings',{...b,verified:true});await refresh();el('payResult').textContent=' Saved';}
   catch(err){el('payResult').textContent=err.message}finally{btn.disabled=false}
 };
 const listing=id=>rows.find(v=>v.id===id);
 const title=t=>t?String(t)[0].toUpperCase()+String(t).slice(1):'';
 const payable=v=>!!v.next_plan||(v.review==='pending'&&v.price>0);
 const reference=v=>v.next_plan?.reported||v.reported_ref||'';
 const planState=v=>reference(v)?(/^[0_-]+$/.test(reference(v))?'invalid':'verify'):
   v.next_plan||v.cleared_by?'unpaid':'business';
 const stages={verify:'Verify bank credit',invalid:'Check reference',unpaid:'Awaiting payment',business:'Review business first'};
 const planSummary=v=>{
   const p=v.next_plan||v,step=planState(v);
   const label=!v.next_plan?'New listing':p.plan===v.plan?'Renewal':'Upgrade';
   return '<div><b>'+e(title(p.plan))+' · '+amount(p.price)+'</b><small>'+label+' · '+e(p.term)+'</small>'+
     (v.next_plan?'<small>Current plan · '+e(title(v.plan))+' ('+e(status(v))+')</small>':'')+'</div>'+
     '<div><span class="stage '+(step==='verify'?'check':'')+'">'+stages[step]+'</span>'+
     (reference(v)?'<small>Submitted · '+e(reference(v))+'</small>':'')+
     (v.portfolio_state==='pending'?'<small>Portfolio review pending</small>':'')+'</div>';
 };
 const row=(r,isRequest)=>{
   const v=isRequest?listing(r.vendor_id):r;
   const name=isRequest?r.name:v.business;
   if(payments&&!payable(v))return '';
   const state=isRequest?r.handled?'handled':r.auto?'routed':'open':payments?planState(v):status(v);
   const filter=el('state').value;
   if(filter!=='all'&&!(filter==='payment'?payable(v):filter==='portfolio'?v.portfolio_state==='pending':filter===state))return '';
   if(isRequest&&el('kind').value&&r.kind!==el('kind').value)return '';
   if(![name,r.phone,r.id,r.brief,r.category,r.city,r.occasion,v?.business,v?.category,v?.city,v?.plan,v?.next_plan?.plan,v?.next_plan?.term,v?.term,reference(v||{})].join(' ').toLowerCase().includes(el('search').value.trim().toLowerCase()))return '';
   if(!isRequest&&payable(v)){
     const when=v.next_plan?.submitted||v.created_at;
     return '<article class="payment-row"><div><b>'+e(name)+'</b><small>'+date(when,true)+'</small>'+tel(v.phone)+'</div>'+
       '<div>'+e(v.category)+'<small>'+e(v.city)+'</small></div>'+planSummary(v)+
       '<button class="go" data-review="'+e(v.id)+'">'+(payments?'Review plan':'Open')+' →</button></article>';
   }
   const details=isRequest?'<div><strong>'+e(r.kind==='match'?['Find a vendor',r.category,r.city,r.occasion].filter(Boolean).join(' · '):r.kind==='quote'?'Quote · '+(v?.business||r.vendor_id):'Plan callback')+'</strong><br>'+e(r.brief)+'<small>'+e([r.locality,r.event_day,r.slot,r.guests?r.guests+' guests':'',r.budget?amount(r.budget):''].filter(Boolean).join(' · '))+'</small><small>'+e(r.share_with==='withdrawn'?'Withdrawn • do not contact':r.share_with==='team'?'SMV only • do not forward':(r.waiting?'No reply in 24h • follow up. ':'')+((r.assigned||[]).map(a=>(listing(a.vendor_id)?.business||'Vendor')+' / '+a.stage).join(', ')||'No match • help customer'))+'</small></div>':
    '<div>'+e(v.category)+'<small>'+e(v.city)+'</small></div><div><b>'+e(v.plan)+' · '+amount(v.price)+'</b><small>'+e(v.price?v.term+' · '+v.payment:'No payment required')+'</small></div>';
   return '<article><div><b>'+e(name)+'</b><small>'+date(r.created_at,true)+'</small>'+tel(r.phone)+'</div>'+details+
   '<div>'+e(title(state))+(isRequest?(v?'<small>Vendor '+tel(v.phone)+'</small>':''):(v.portfolio_state==='pending'?'<small>Portfolio review pending</small>':v.expires_at?'<small>Until '+date(v.expires_at)+'</small>':''))+'</div>'+
   (isRequest?r.handled?'':'<button data-done="'+r.id+'">Mark handled</button>':'<button data-review="'+v.id+'">Open →</button>')+'</article>';
 };
 function render(){
   el('applications').textContent='Applications · '+rows.filter(v=>v.review==='pending'||v.portfolio_state==='pending').length+' pending';
   el('payments').textContent='Plan requests · '+rows.filter(payable).length;
   el('requests').textContent='Quotes & callbacks · '+requests.filter(r=>!r.handled&&!r.auto).length+' open';
   el('kind').hidden=!inbox;
   el('demand').hidden=!inbox;
   if(inbox){
     const demand=new Map();
     for(const r of requests.filter(r=>r.kind==='match'&&!r.handled&&!r.auto)){
       const s=r.city+' / '+r.category;
       demand.set(s,1+(demand.get(s)||0));
     }
     el('demand').textContent=demand.size?'Open needs · '+[...demand].sort((a,b)=>b[1]-a[1]).slice(0,5).map(([s,n])=>s+' ('+n+')').join(' · '):'';
   }
   const records=payments?rows.filter(payable).sort((a,b)=>Date.parse(b.next_plan?.submitted||b.created_at)-Date.parse(a.next_plan?.submitted||a.created_at)):inbox?requests:rows;
   el('rows').innerHTML=records.map(r=>row(r,inbox)).join('')||'<article>'+(payments&&!records.length?'No outstanding plan requests. New paid applications, upgrades and renewals will appear here.':'No matching records.')+'</article>';
 }
 function tab(next){
   inbox=next==='requests';payments=next==='payments';
   for(const id of ['applications','payments','requests']){
     el(id).classList.toggle('on',next===id);el(id).setAttribute('aria-pressed',String(id===next));
   }
   el('guidance').textContent=inbox?'Customer quotes, matching enquiries and plan callbacks. For upgrades, open Plan requests.':
     payments?'Paid applications, upgrades and renewals. Check the actual credit in the SMV bank account before activation.':
     'Review new listings and portfolio changes here. Paid applications also appear in Plan requests.';
   const filters=inbox?['open','all','routed','handled']:payments?['all','verify','invalid','unpaid','business']:['all','pending','portfolio','payment','approved','expired','paused','declined'];
   el('state').innerHTML=filters.map(x=>'<option value="'+x+'">'+(stages[x]||title(x))+'</option>').join('');
   el('search').placeholder=inbox?'Name, phone or service':'Name, phone, plan or reference';
   el('search').value='';render();
 }
 function route(){
   const key=location.hash.slice(1);
   tab(['payments','requests'].includes(key)?key:'applications');
 }
 async function refresh(){
   el('refresh').disabled=true;
   try{
     const x=await api('queue');rows=x.rows;requests=x.requests;
     const cfg=x.settings||{};el('payStatus').textContent=cfg.upi?cfg.payee+' · '+cfg.upi:'Off · call for payment';
     el('upi').elements.upi.value=cfg.upi||'';el('upi').elements.payee.value=cfg.payee||'';el('upi').elements.verified.checked=false;
     el('desk').hidden=false;render();
     el('msg').className='';el('msg').textContent='';
   }catch(err){el('msg').className='error';el('msg').textContent=err.message;el('desk').hidden=true}
   finally{el('refresh').disabled=false}
 }
 function planEditor(detail,v,plans){
   const host=detail.querySelector('#planReview');
   const active=v.review==='approved';
   host.innerHTML='<h3>'+(active?'Upgrade free listing':'Choose plan & approve')+'</h3>'+
     '<div class="pickers"><label>Final plan<select name="plan" id="finalPlan">'+plans.map(t=>
       '<option value="'+e(t.id)+'" '+(t.id===v.plan?'selected ':'')+(t.fits?'':'disabled')+'>'+e(t.title)+(t.fits?'':' · portfolio too large')+'</option>').join('')+
     '</select></label><label id="termLabel">Billing period<select id="finalTerm" name="term"><option value="monthly">Monthly</option><option value="yearly">Yearly</option></select></label></div>'+
     '<p id="selectedPrice" role="status"></p><div id="planActions"></div>';
   const tier=el('finalPlan'),term=el('finalTerm'),actions=el('planActions');
   term.value=v.term;
   function renderDecision(){
     const pick=plans.find(t=>t.id===tier.value),price=pick[term.value],paid=Boolean(price);
     el('termLabel').hidden=!paid;
     if(!paid)term.value='monthly';
     el('selectedPrice').textContent=pick.title+' · '+amount(price)+(paid?' / '+(term.value==='yearly'?'year':'month'):' · No expiry')+' · '+pick.photos+' photos · '+pick.packages+' packages';
     if(!paid&&active){actions.textContent='Free is already active. Choose a paid plan to upgrade.';return;}
     actions.innerHTML=(paid?'<label>Next step<select id="finalStep" name="mode"><option value="prepare">Save plan · wait for payment</option><option value="publish">Payment received · activate now</option></select></label>':'<input type="hidden" name="mode" value="publish">')+
       '<div id="planPayment"></div>'+
       '<label><input type="checkbox" required name="checked"> I verified the business, portfolio rights and the vendor’s agreement to this plan and billing period.</label>'+
       '<button class="go" type="submit" id="savePlan"></button>';
     function payment(){
       const publish=!paid||el('finalStep').value==='publish';
       host.elements.checked.checked=false;
       el('planPayment').innerHTML=paid&&publish?
         '<label>Bank reference<input name="reference" required pattern="(?![0_\\-]+$)[A-Za-z0-9_\\-]{6,64}" title="Use a real transaction reference. Placeholder zeros are invalid." minlength="6" maxlength="64" autocomplete="off"></label>'+
         '<label>Amount received (₹)<input type="number" name="amount" min="'+price+'" max="'+price+'" required placeholder="'+price+'"></label>'+
         '<label><input type="checkbox" name="received" required> I checked the full credit in the SMV bank account.</label>':
         paid?'<p>'+(active?'Free stays live until the payment is verified.':'The application will stay pending until payment is verified.')+'</p>':'';
       el('savePlan').textContent=publish?(active?'Activate ':'Approve & publish ')+pick.title:'Save '+pick.title+' for payment';
     }
     if(paid)el('finalStep').onchange=payment;
     payment();
   }
   tier.onchange=term.onchange=renderDecision;
   renderDecision();
   host.onsubmit=async ev=>{
     ev.preventDefault();
     const b=Object.fromEntries(new FormData(host));
     const p=plans.find(x=>x.id===b.plan);
     if(!p||!b.checked)return;
     const price=p[b.term],label=p.title+' · '+amount(price)+(price?' / '+(b.term==='yearly'?'year':'month'):'');
     if(!confirm((b.mode==='publish'?'Activate ':'Save for payment · ')+label+' for '+v.business+'?'))return;
     const controls=detail.querySelectorAll('button,select,input');
     controls.forEach(x=>x.disabled=true);
     try{
       const r=await api('admin-plan',{...b,id:v.id,revision:v.revision,price,checked:true,received:!!b.received});
       el('modal').close();await refresh();
       if(!el('desk').hidden)el('msg').textContent=v.business+' · '+r.plan+(r.review==='approved'?' is active.':' saved. Payment verification pending.');
     }catch(err){el('err').textContent=err.message;el('err').scrollIntoView();}
     finally{controls.forEach(x=>x.disabled=false);}
   };
 }
 function review({card:v,photos,receipts,portfolio,choices=[]}){
   const p=v.profile,renew=v.review==='approved'||(v.review==='paused'&&Date.parse(v.expires_at)<=Date.now());
   const collect=!!v.next_plan||v.price&&(v.payment!=='verified'||renew);
   const approve=v.review!=='declined'&&(!renew||v.price||v.next_plan);
   const reject=v.next_plan?'':v.review==='approved'?'pause':v.review==='pending'?'decline':'';
   const detail=el('detail'),order=v.next_plan,collectPrice=order?order.price:v.price;
   const clearance=v.account_id&&v.review==='pending'&&v.price&&!v.cleared_by;
   detail.innerHTML='<small>'+e(v.category)+' · '+e(p.area)+', '+e(v.city)+'</small><h2>'+e(v.business)+'</h2>'+
   '<p>'+e(v.owner_name)+' &nbsp; '+tel(v.phone)+'<small>'+e(v.id)+'</small></p><p>'+e(p.about)+'</p><p>'+e(p.events.join(' · '))+'</p>'+
   photos.map((s,i)=>'<a target="_blank" rel="noopener" href="'+e(s)+'"><img alt="Photo '+(i+1)+'" src="'+e(s)+'"></a>').join('')+
   [p.instagram,p.video].filter(Boolean).map(s=>'<p><a target="_blank" rel="noopener noreferrer" href="'+e(s)+'">'+e(s)+' ↗</a></p>').join('')+
   p.packages.map(k=>'<p><b>'+e(k.name)+' · '+amount(k.price)+'</b><br>'+e(k.info)+'</p>').join('')+
   '<h3>'+e(v.plan)+' · '+amount(v.price)+(v.price?' / '+e(v.term):'')+' · '+e(status(v))+'</h3>'+
   (v.review_note?'<p>'+e(v.review_note)+'</p>':'')+(v.expires_at?'<p>Plan ends '+date(v.expires_at,true)+'</p>':'')+
   (status(v)==='approved'?'<p><a href="https://selectmyvenue.com/vendor.html?id='+v.id+'" target="_blank" rel="noopener">Public profile ↗</a></p>':'')+
   receipts.map(r=>'<p>Verified '+amount(r.price)+' · '+e(r.reference)+' · '+date(r.confirmed_at)+'</p>').join('')+
   (choices.length?'<form id="planReview"></form>':clearance?'<form id="clear"><b>Step 1 · Check the business before payment</b><label><input required type="checkbox" name="checked"> I verified the business, contact, packages and rights to these photos.</label><button class="go">Unlock payment instructions</button></form>':'')+
   (order?'<section id="order"><small>'+ (v.plan===order.plan?'Renewal':'Upgrade')+' request'+(order.submitted?' · '+date(order.submitted,true):'')+'</small><h3>'+e(title(v.plan))+' → '+e(title(order.plan))+' · '+amount(order.price)+' / '+e(order.term)+'</h3><p>Submitted bank reference · '+e(order.reported||'Not submitted')+'</p>'+
     (planState(v)==='invalid'?'<p class="warning">Placeholder reference. Do not activate from this value. Confirm the actual transaction with your bank or cancel an unpaid test below.</p>':'')+'</section>':'')+
   (!choices.length&&approve?'<form id="approve"><b>'+(order?(v.plan===order.plan?'Review renewal':'Review upgrade'):renew?'Renew plan':'Review for publication')+'</b>'+
    '<label><input required type="checkbox" name="checked"> I verified the business, contact, packages and image permissions.</label>'+
    (collect?'<p>Match the credit with the SMV bank statement. A submitted reference is not proof of payment.'+(!renew&&v.reported_ref?' Vendor supplied <b>'+e(v.reported_ref)+'</b>.':'')+'</p>'+
    '<label>Bank reference from SMV statement<input required name="reference" pattern="(?![0_\\-]+$)[A-Za-z0-9_\\-]{6,64}" title="Use the bank reference from the statement. Placeholder zeros are invalid." minlength="6" maxlength="64" autocomplete="off"></label><label>Amount received (₹)<input name="amount" type="number" required placeholder="'+collectPrice+'" min="'+collectPrice+'" max="'+collectPrice+'"></label>'+
    '<label><input required type="checkbox" name="received"> I confirmed the full payment in the SMV account.</label>':'')+
    '<button class="go">'+(order?'Verify bank credit & activate':renew?'Record payment & renew':v.review==='paused'?'Restore profile':'Approve & publish')+'</button></form>':'')+
   (order?'<form id="cancel"><strong>Cancel plan request</strong><p id="paymentHelp">For an unpaid or test request, first check for incoming funds. The current listing and plan stay unchanged.</p><label>Internal reason<input name="note" required minlength="3" maxlength="400" placeholder="Reason for cancellation"></label><button>Cancel plan request</button></form>':'')+
   (reject?'<form id="hold"><label>Internal reason<textarea name="note" required minlength="3" maxlength="400"></textarea></label><button>'+(reject==='pause'?'Unpublish & pause':'Decline application')+'</button></form>':'');
   if(order){
     const orderBox=el('order');
     detail.querySelector('h2').after(orderBox);
   }
   if(portfolio){
     const d=portfolio,pr=d.profile;
     detail.insertAdjacentHTML('afterbegin','<section style="border:2px solid #18745f;border-radius:12px;padding:16px;margin-bottom:16px"><h2>Pending portfolio review</h2><p>Current public listing remains unchanged until approval. Compare the proposed details with the current listing below.</p>'+
       '<h3>'+e(d.business)+'</h3><p>'+e(d.owner_name)+' · '+tel(d.phone)+'</p><p>'+e(d.category)+' · '+e(pr.area)+', '+e(d.city)+'</p><p>'+e(pr.about)+'</p><p>'+e(pr.events.join(' · '))+'</p>'+
       d.photos.map((url,i)=>'<a target="_blank" rel="noopener" href="'+e(url)+'"><img alt="Proposed photo '+(i+1)+'" src="'+e(url)+'"></a>').join('')+
       [pr.instagram,pr.video].filter(Boolean).map(url=>'<p><a target="_blank" rel="noopener noreferrer" href="'+e(url)+'">'+e(url)+'</a></p>').join('')+
       pr.packages.map(k=>'<p><b>'+e(k.name)+' · '+amount(k.price)+' / '+e(k.unit)+'</b><br>'+e(k.info)+'</p>').join('')+
       (v.review==='approved'?'<form id="portfolio-approve"><label><input type="checkbox" name="checked" required> I verified the business, details, contact and rights to all proposed photos.</label><button class="go">Approve & publish changes</button></form>':'<p>Restore the listing before approval.</p>')+
       '<form id="portfolio-decline"><label>Reason for returning to vendor<textarea name="note" required minlength="3" maxlength="400"></textarea></label><button>Return changes</button></form></section>');
   }
   const pref=v.notification_preferences||{};
   detail.insertAdjacentHTML('beforeend','<section style="margin-top:16px"><h3>Notification preferences</h3><p>Email: '+(pref.emailEnabled?e(pref.email)+' (unverified)':'Not opted in')+' · WhatsApp: '+(pref.whatsapp?'Opted in, unverified':'Not opted in')+'. External delivery is off; dashboard is active.</p></section>');
   if(choices.length)planEditor(detail,v,choices);
   detail.querySelectorAll('form:not(#planReview)').forEach(f=>f.onsubmit=async ev=>{
     ev.preventDefault();
     const portfolioAction=f.id.startsWith('portfolio-');
     const decision=portfolioAction?f.id.replace('portfolio-',''):f.id==='hold'?reject:f.id!=='approve'?f.id:order?'activate':renew?'renew':'approve';
     const prompt=decision==='activate'?'Activate '+title(order.plan)+' · '+amount(order.price)+' / '+order.term+' for '+v.business+' after confirming the bank credit?':decision==='cancel'?'Cancel this plan request for '+v.business+'? Confirm no payment was received.':'Confirm '+decision+' for '+v.business+'?';
     if(!confirm(prompt))return;
     const b=Object.fromEntries(new FormData(f));
     const buttons=detail.querySelectorAll('button');
     buttons.forEach(x=>x.disabled=true);
     try{
       await api(portfolioAction?'portfolio-decision':'decide',{...b,checked:!!b.checked,received:!!b.received,id:v.id,revision:v.revision,decision});
       el('modal').close();await refresh();
       if(!el('desk').hidden&&order&&!portfolioAction)el('msg').textContent=v.business+(decision==='cancel'?' · Request cancelled. Current plan unchanged.':' · '+title(order.plan)+' is active.');
     }catch(err){el('err').textContent=err.message;el('err').scrollIntoView();buttons.forEach(x=>x.disabled=false)}
   });
   el('err').textContent='';el('modal').showModal();el('modal').scrollTop=0;
 }
 el('rows').onclick=async ev=>{
   const btn=ev.target.closest('button');if(!btn)return;btn.disabled=true;
   try{
     if(btn.dataset.review)review(await api('review',{id:btn.dataset.review}));
     if(btn.dataset.done){await api('handled',{id:btn.dataset.done});await refresh()}
   }catch(err){el('msg').className='error';el('msg').textContent=err.message}finally{btn.disabled=false}
 };
 el('search').oninput=el('state').onchange=el('kind').onchange=render;
 el('close').onclick=()=>el('modal').close();
 el('refresh').onclick=refresh;for(const id of ['applications','payments','requests'])el(id).onclick=()=>{
   if(location.hash==='#'+id)tab(id);else location.hash=id;
 };
 window.addEventListener('hashchange',route);
 client.auth.onAuthStateChange((event,s)=>{if(event==='SIGNED_OUT'||(uid&&s&&s.user.id!==uid))exit()});
 route();refresh();
})();

