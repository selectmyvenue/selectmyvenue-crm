'use strict';
(()=>{
 const {client,el,esc:e,date}=window.SMV;
 const base='https://uajqwyoqbbswkfiwosyw.supabase.co/functions/v1/smv-vendors?action=';
 const apiKey='sb_publishable_hfiuO4ZRn4VZmEkrN2RV-A_lZX_R3z7';
 let rows=[],requests=[],inbox=false,uid;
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
 const listing=id=>rows.find(v=>v.id===id);
 const row=(r,isRequest)=>{
   const v=isRequest?listing(r.vendor_id):r;
   const name=isRequest?r.name:v.business;
   let state=isRequest?r.handled?'handled':'open':status(v);
   if(el('state').value!=='all'&&el('state').value!==state)return '';
   if(isRequest&&el('kind').value&&r.kind!==el('kind').value)return '';
   if(![name,r.phone,r.id,r.brief,r.category,r.city,r.occasion,v?.business,v?.category,v?.city,v?.plan].join(' ').toLowerCase().includes(el('search').value.trim().toLowerCase()))return '';
   const details=isRequest?'<div><strong>'+e(r.kind==='match'?['Find a vendor',r.category,r.city,r.occasion].filter(Boolean).join(' · '):r.kind==='quote'?'Quote · '+(v?.business||r.vendor_id):'Plan callback')+'</strong><br>'+e(r.brief)+'</div>':
    '<div>'+e(v.category)+'<small>'+e(v.city)+'</small></div><div><b>'+e(v.plan)+' · '+amount(v.price)+'</b><small>'+e(v.price?v.term+' · '+v.payment:'No payment required')+'</small></div>';
   return '<article><div><b>'+e(name)+'</b><small>'+date(r.created_at,true)+'</small>'+tel(r.phone)+'</div>'+details+
   '<div>'+e(state)+(isRequest?(v?'<small>Vendor '+tel(v.phone)+'</small>':''):(v.expires_at?'<small>Until '+date(v.expires_at)+'</small>':v.price?'<small>Call for manual payment</small>':''))+'</div>'+
   (isRequest?r.handled?'':'<button data-done="'+r.id+'">Mark handled</button>':'<button data-review="'+v.id+'">Open →</button>')+'</article>';
 };
 function render(){
   el('applications').textContent='Applications · '+rows.filter(v=>v.review==='pending').length+' pending';
   el('requests').textContent='Vendor requests · '+requests.filter(r=>!r.handled).length+' open';
   el('kind').hidden=!inbox;
   el('demand').hidden=!inbox;
   if(inbox){
     const demand=new Map();
     for(const r of requests.filter(r=>r.kind==='match'&&!r.handled)){
       const s=r.city+' / '+r.category;
       demand.set(s,1+(demand.get(s)||0));
     }
     el('demand').textContent=demand.size?'Open needs · '+[...demand].sort((a,b)=>b[1]-a[1]).slice(0,5).map(([s,n])=>s+' ('+n+')').join(' · '):'';
   }
   el('rows').innerHTML=(inbox?requests:rows).map(r=>row(r,inbox)).join('')||'<article>No matching records.</article>';
 }
 function tab(next){
   inbox=next;el('applications').classList.toggle('on',!inbox);el('requests').classList.toggle('on',inbox);
   el('state').innerHTML=(inbox?['open','all','handled']:['all','pending','approved','expired','paused','declined']).map(x=>'<option value="'+x+'">'+x[0].toUpperCase()+x.slice(1)+'</option>').join('');
   el('search').value='';render();
 }
 async function refresh(){
   el('refresh').disabled=true;
   try{
     const x=await api('queue');rows=x.rows;requests=x.requests;
     el('desk').hidden=false;render();
     el('msg').textContent='';
   }catch(err){el('msg').textContent=err.message;el('desk').hidden=true}
   finally{el('refresh').disabled=false}
 }
 function review({card:v,photos,receipts}){
   const p=v.profile,renew=v.review==='approved'||(v.review==='paused'&&Date.parse(v.expires_at)<=Date.now());
   const collect=v.price&&(v.payment!=='verified'||renew);
   const approve=v.review!=='declined'&&(!renew||v.price);
   const reject=v.review==='approved'?'pause':v.review==='pending'?'decline':'';
   const detail=el('detail');
   detail.innerHTML='<small>'+e(v.category)+' · '+e(p.area)+', '+e(v.city)+'</small><h2>'+e(v.business)+'</h2>'+
   '<p>'+e(v.owner_name)+' &nbsp; '+tel(v.phone)+'<small>'+e(v.id)+'</small></p><p>'+e(p.about)+'</p><p>'+e(p.events.join(' · '))+'</p>'+
   photos.map((s,i)=>'<a target="_blank" rel="noopener" href="'+e(s)+'"><img alt="Photo '+(i+1)+'" src="'+e(s)+'"></a>').join('')+
   [p.instagram,p.video].filter(Boolean).map(s=>'<p><a target="_blank" rel="noopener noreferrer" href="'+e(s)+'">'+e(s)+' ↗</a></p>').join('')+
   p.packages.map(k=>'<p><b>'+e(k.name)+' · '+amount(k.price)+'</b><br>'+e(k.info)+'</p>').join('')+
   '<h3>'+e(v.plan)+' · '+amount(v.price)+(v.price?' / '+e(v.term):'')+' · '+e(status(v))+'</h3>'+
   (v.review_note?'<p>'+e(v.review_note)+'</p>':'')+(v.expires_at?'<p>Plan ends '+date(v.expires_at,true)+'</p>':'')+
   (status(v)==='approved'?'<p><a href="https://selectmyvenue.com/vendor.html?id='+v.id+'" target="_blank" rel="noopener">Public profile ↗</a></p>':'')+
   receipts.map(r=>'<p>Verified '+amount(r.price)+' · '+e(r.reference)+' · '+date(r.confirmed_at)+'</p>').join('')+
   (approve?'<form id="approve"><b>'+(renew?'Renew plan':'Review for publication')+'</b>'+
    '<label><input required type="checkbox" name="checked"> I verified the business, contact, packages and image permissions.</label>'+
    (collect?'<p>Call the vendor to arrange payment. Confirm the credit independently.'+(!renew&&v.reported_ref?' Vendor supplied <b>'+e(v.reported_ref)+'</b>.':'')+'</p>'+
    '<label>Bank reference<input required name="reference" minlength="6" maxlength="64" autocomplete="off"></label><label>Amount received (₹)<input name="amount" type="number" required min="'+v.price+'" max="'+v.price+'"></label>'+
    '<label><input required type="checkbox" name="received"> I confirmed the full payment in the SMV account.</label>':'')+
    '<button class="go">'+(renew?'Record payment & renew':v.review==='paused'?'Restore profile':'Approve & publish')+'</button></form>':'')+
   (reject?'<form id="hold"><label>Internal reason<textarea name="note" required minlength="3" maxlength="400"></textarea></label><button>'+(reject==='pause'?'Unpublish & pause':'Decline application')+'</button></form>':'');
   detail.querySelectorAll('form').forEach(f=>f.onsubmit=async ev=>{
     ev.preventDefault();
     const decision=f.id==='hold'?reject:renew?'renew':'approve';
     if(!confirm('Confirm '+decision+' for '+v.business+'?'))return;
     const b=Object.fromEntries(new FormData(f));
     const buttons=detail.querySelectorAll('button');
     buttons.forEach(x=>x.disabled=true);
     try{
       await api('decide',{...b,checked:!!b.checked,received:!!b.received,id:v.id,revision:v.revision,decision});
       el('modal').close();await refresh();
     }catch(err){el('err').textContent=err.message;el('err').scrollIntoView();buttons.forEach(x=>x.disabled=false)}
   });
   el('err').textContent='';el('modal').showModal();el('modal').scrollTop=0;
 }
 el('rows').onclick=async ev=>{
   const btn=ev.target.closest('button');if(!btn)return;btn.disabled=true;
   try{
     if(btn.dataset.review)review(await api('review',{id:btn.dataset.review}));
     if(btn.dataset.done){await api('handled',{id:btn.dataset.done});await refresh()}
   }catch(err){el('msg').textContent=err.message}finally{btn.disabled=false}
 };
 el('search').oninput=el('state').onchange=el('kind').onchange=render;
 el('close').onclick=()=>el('modal').close();
 el('refresh').onclick=refresh;el('applications').onclick=()=>tab(false);el('requests').onclick=()=>tab(true);
 client.auth.onAuthStateChange((event,s)=>{if(event==='SIGNED_OUT'||(uid&&s&&s.user.id!==uid))exit()});
 tab(false);refresh();
})();
