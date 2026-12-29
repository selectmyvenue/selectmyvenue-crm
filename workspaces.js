'use strict';
(() => {
 const groups=[
   ['Customer operations',[
    ['enquiries','Enquiries & assignments','Manage leads, compare venues and assign partners.','M4 4h16v16H4zM8 9h8M8 13h8M8 17h4'],
    ['matching','Smart Venue Matches','Review ranked options and reasons for each score.','M4 17l5-5 4 3 7-9M14 6h6v6'],
    ['customer360','Customer 360','See previous conversations and enquiry history.','M16 8a4 4 0 1 1-8 0 4 4 0 1 1 8 0M4 21a8 7 0 0 1 16 0'],
    ['operations','Follow-ups & quality','Work through callbacks and incomplete customer briefs.','M12 3a9 9 0 1 1 0 18 9 9 0 1 1 0-18M12 7v6l4 2','SMVLiveOperations']
   ]],
   ['Venues & partners',[
    ['vendor-leads','Vendor Leads','Contact advertising leads and track follow-ups. Approve listings in Event vendors.','M3 5h18v15H3zM3 10h18M8 5V3M16 5V3M8 15h8'],
    ['vendor-desk.html','Event vendors','Approve applications, review plan requests, verify payments and manage quotes.','M3 9h18L18 3H6L3 9M5 9v12h14V9M9 21v-7h6v7'],
    ['venues','Venue Management','Edit listings, check missing details and manage visibility.','M3 21h18M6 21V4h12v17M10 8h4M10 12h4M10 21v-5h4v5'],
    ['trust','Venue quality','Check duplicate profiles and missing venue information.','M12 3l8 3v5q0 7-8 10-8-3-8-10V6zM8 12l3 3 5-6','SMVVenueTrustCentre'],
    ['partner','Partner responses','Check availability replies and response times.','M3 5h18v12H9l-6 4zM7 9h10M7 13h6','SMVPartnerResponseCentre'],
    ['plans','Plans & renewals','Track trials, plan periods and expiry dates.','M4 6h16v15H4zM8 3v6M16 3v6M4 11h16M9 16h6']
   ]],
   ['Finance & people',[
    ['billing/','Billing Centre','Find invoices, payment references and outstanding records.','M5 3h14v18l-4-2-3 2-3-2-4 2zM9 7h6M9 11h6M9 15h3'],
    ['hr/','HR Portal','Recruitment, onboarding, letters and documents.','M3 6h18v14H3zM8 6V3h8v3M3 11q9 4 18 0M12 11v4'],
    ['employees.html','Employee access','Manage logins, assignment permissions and activity.','M5 10h14v11H5zM8 10V7a4 4 0 1 1 8 0v3M12 14v3'],
    ['employee/index.html','Employee CRM','Sign in to work leads and assign venues with permission.','M3 4h18v13H3zM9 21h6M12 17v4M7 9h10M7 13h6']
   ]],
   ['Management',[
    ['bi','Business intelligence','Review pipeline, team performance and revenue.','M4 20h16M6 16V9M12 16V4M18 16v-5','SMVBusinessIntelligence'],
    ['quality','Growth & quality','Review operational gaps and lead quality trends.','M3 13h5l3-9 4 16 2-7h4','SMVGrowthQualityCentre']
   ]]
 ];
 const modules={matching:'SMVSmartMatchDesk',customer360:'SMVCustomer360'};
 const desks=groups.flatMap(g=>g[1]);
 const path=k=>/[/.]/.test(k)?k:'dashboard.html?space='+k;
 const el=id=>document.getElementById(id);
 if(!el('directory')){
   window.SMVOpenWorkspace=()=>{
     const key=new URLSearchParams(location.search).get('space')||'enquiries';
     const desk=desks.find(r=>r[0]===key);
     if(!desk||/[/.]/.test(key))return;
     document.title=desk[1]+' · SMV';
     if(key==='venues'||key==='plans'){
       el('venueManagementBtn')?.click();
       if(key==='plans')el('venuePlanCenterBtn')?.click();
     }else if(key!=='enquiries'&&key!=='vendor-leads'){
       const tool=window[desk[4]||modules[key]];
       if(tool?.open)tool.open();else window.SMVBusinessOS?.open();
     }
   };
   return;
 }
 const gate=el('gate'),dir=el('directory');
 const signin=()=>{dir.hidden=true;el('logout').hidden=true;gate.hidden=false;location.replace('login.html');};
 async function start(){
   const {client}=window.SMV;
   const {data,error}=await client.auth.getSession();
   if(error)throw error;
   if(!data.session)return signin();
   const {data:ok,error:denied}=await client.rpc('smv_is_active_staff');
   if(denied)throw denied;
   if(ok!==true){gate.textContent='Administrator access required. Use the employee sign-in for team accounts.';const a=document.createElement('a');a.href='employee/index.html';a.textContent=' Employee CRM';gate.append(a);return;}
   client.auth.onAuthStateChange((event,s)=>{if(event==='SIGNED_OUT'||(s&&s.user.id!==data.session.user.id))signin();});
   el('logout').onclick=async()=>{const {error}=await client.auth.signOut({scope:'local'});if(error)el('fresh').textContent='Could not sign out. Try again.';else signin();};
   el('date').textContent=new Intl.DateTimeFormat('en-IN',{dateStyle:'full',timeZone:'Asia/Kolkata'}).format(new Date());
   const render=()=>{
     const query=el('find').value.trim().toLowerCase();
     el('desks').innerHTML=groups.map(([name,items])=>{
       const found=items.filter(r=>[name,...r.slice(0,3)].join(' ').toLowerCase().includes(query));
       return found.length?'<section><h2>'+name+'</h2><div class="grid">'+found.map(([k,title,description,icon])=>
         '<a href="'+path(k)+'" target="_blank" rel="noopener"><svg aria-hidden="true" viewBox="0 0 24 24"><path d="'+icon+'"/></svg><span><b>'+title+'</b><small>'+description+'</small></span><i aria-hidden="true">↗</i></a>').join('')+'</div></section>':'';
     }).join('');
     el('empty').hidden=!!el('desks').childElementCount;
   };
   async function refresh(){
     if(el('refresh').disabled)return;
     el('refresh').disabled=true;el('fresh').textContent='Refreshing…';
     const results=await Promise.allSettled([['leads','customer_enquiries','status','new'],['venues','venues','venue_status','pending'],['bills','venue_billing_records','status','pending']].map(async([id,table,key,value])=>{
       const {count,error}=await client.from(table).select('id',{head:true,count:'exact'}).eq(key,value);
       el(id).textContent=error?'—':count??'—';if(error)throw error;
     }));
     el('fresh').textContent=results.some(r=>r.status==='rejected')?'Some totals unavailable':'Updated '+new Date().toLocaleTimeString('en-IN',{timeZone:'Asia/Kolkata',hour:'2-digit',minute:'2-digit'})+' IST';
     el('refresh').disabled=false;
   }
   el('refresh').onclick=refresh;el('find').oninput=render;
   document.addEventListener('visibilitychange',()=>{if(!document.hidden)refresh();});
   render();gate.hidden=true;dir.hidden=false;el('logout').hidden=false;await refresh();
 }
 start().catch(()=>{gate.hidden=false;gate.textContent='Could not load workspaces. Check your connection and reload.';});
})();
