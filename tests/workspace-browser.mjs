import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';

// The browser is fully offline for these scenarios. Only synthetic records are used.
function simulate(){
 const lead={id:42,customer_name:'Example customer',mobile:'9999999999',source:'Website',created_at:'2026-12-14T02:40:00Z',updated_at:'v1',internal_notes:'Sample call',status:'new',assigned_to:'agent',preferred_area:'Sector 67',location:'Gurgaon',guests:120,occasion:'Wedding',event_date:'2031-08-11',budget_per_person:1000,food_preference:'Veg'};
 if(location.search==='?space=vendor-leads')Object.assign(lead,{vendor_meta_id:'10001234',occasion:'Vendor Registration',source:'Meta Ads - Vendor Form'});
 const venue={city:'Gurugram',area:'Sector 67',food_veg:true,price_min_per_person:850,capacity_min:100,capacity_max:200,venue_type:'Hotel',event_types:['Wedding'],venue_status:'approved',verification_status:'verified',plan_status:'active',public_profile_details:{dinnerVeg:950,spaces:[{kind:'Indoor Banquet Hall',name:'Main hall',seated:150,floating:180}]},updated_at:'v1'};
 window.saved=[];window.updates=[];
 const data={user:{id:'agent'},session:{user:{id:'agent'}}};
 const client={
   auth:{getSession:async()=>({data}),getUser:async()=>({data}),onAuthStateChange(){}},
   realtime:{setAuth:async()=>{}},
   channel:()=>({on(){return this;},subscribe(){return this;}}),removeChannel(){},
   from(table){
     return {select(){return this;},eq(){return this;},order(){return this;},range(){return this;},in(){return this;},neq(){return this;},limit(){return this;},gte(){return this;},not(){return this;},is(){return this;},lt(){return this;},lte(){return this;},gt(){return this;},or(){return this;},
       single:async()=>({data:table==='customer_enquiries'?{...lead}:{full_name:'Agent',is_active:true,role:'agent'}}),
       then(resolve){resolve({data:table==='customer_enquiries'?[lead]:[],count:1});}};
   },
   async rpc(name,args){
     if(name==='smv_is_active_staff'||name==='is_crm_staff')return {data:true};
     if(name==='smv_employee_venue_counts')return {data:{42:2}};
     if(name==='smv_employee_save_lead'){
       if(args.p_expected_updated_at!==lead.updated_at)return {error:{code:'40001',message:'Conflict'}};
       window.updates.push(args);
       Object.assign(lead,args.p_patch,{updated_at:'v'+(window.updates.length+1)});
       return {data:{...lead}};
     }
     if(name!=='smv_team_assignment'){
       if(location.pathname.endsWith('/dashboard.html'))return {data:[]};
       throw Error('Unexpected request '+name);
     }
     if(args.p_action==='status')return {data:{scope:window.access||'own',assigned:1,all:1,new:1,interested:0,'call-back':0,'follow-up':0,'not-pick':0}};
     if(args.p_action==='matches')return {data:{lead,version:'v1',venues:[{...venue,id:'a',venue_name:'Alpha <img>'},{...venue,id:'b',venue_name:'Beta'},{...venue,id:'c',venue_name:'Gamma',capacity_max:10}]}};
     if(args.p_action==='save'){window.saved.push(args.p_input);return {data:{assigned:2}};}
     throw Error('Unexpected request');
   }
 };
 window.supabase={createClient:()=>client};
}
export async function testWorkspaces(browser){
 for(const width of [1365,390]){
   const page=await browser.newPage({viewport:{width,height:844}});
   page.setDefaultTimeout(6500);
   const errors=[];
   page.on('pageerror',e=>console.error('Runtime issue',e.message));
   page.on('pageerror',e=>errors.push(e.message));
   await page.route('**/*',async route=>{
     const url=new URL(route.request().url());
     if(url.hostname==='cdn.jsdelivr.net'&&url.pathname.includes('supabase'))return route.fulfill({body:'('+simulate.toString()+')()',contentType:'text/javascript'});
     if(url.hostname!=='smv.invalid')return route.abort();
     const file=url.pathname==='/'?'/workspaces.html':url.pathname;
     if(!/^\/(?:employee\/)?[a-z0-9.-]+\.(html|js|css|png)$/.test(file))return route.abort();
     await route.fulfill({body:await readFile(new URL('..'+file,import.meta.url)),contentType:({html:'text/html',css:'text/css',js:'text/javascript',png:'image/png'})[file.split('.').pop()]});
   });
   try{
     await page.goto('https://smv.invalid/');
     await page.waitForSelector('#directory:not([hidden])');
     assert.equal(await page.locator('#desks a[target="_blank"][rel="noopener"]').count(),16);
     assert.equal(await page.locator('#desks a[href="dashboard.html?space=vendor-leads"]').count(),1);
     assert.equal(await page.locator('#desks a[href="vendor-desk.html"]').count(),1);
     assert.equal(await page.locator('#desks a[href="employee/index.html"]').count(),1);
     assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
     await page.fill('#find','billing');
     assert.equal(await page.locator('#desks a').count(),1);
     await page.goto('https://smv.invalid/dashboard.html?space=vendor-leads');
     await page.waitForSelector('#smvIntake');
     if (width<600) {
       await page.waitForSelector('.smv-mobile-lead-card[data-lead-id="42"] .smv-mobile-lead-summary');
       await page.click('.smv-mobile-lead-card[data-lead-id="42"] .smv-mobile-lead-summary');
       await page.waitForSelector('.smv-mobile-lead-card [data-smv-proxy="view"]');
       assert.equal(await page.locator('.smv-mobile-lead-card [data-smv-proxy="assign"]').count(),0);
       assert.match(await page.locator('.smv-mobile-lead-card .smv-mobile-lead-details').innerText(),/Vendor lead/i);
     } else await page.waitForSelector('#leadsTableBody .crm-lead-row');
     assert.equal(await page.locator('#smvIntake').inputValue(),'vendors');
     assert.equal(await page.locator('#leadsTableBody [data-action="assign-venue"]').count(),0);
     assert.equal(await page.locator('#leadsTableBody a[href*="vendor-plans.html"]').count(),1);
     if(width===1365){
       const routes={
         enquiries:'.crm-main',venues:'#venueManagementSection',plans:'#smvPlanCenterPanel',
         matching:'#smvSmartMatchDesk',operations:'#smvLiveOperations',customer360:'#smvCustomer360',
         partner:'#smvPartnerResponseCentre',trust:'#smvVenueTrustCentre',bi:'#smvBusinessIntelligence',quality:'#smvGrowthQualityCentre'
       };
       for(const [space,selector] of Object.entries(routes)){
         console.log('Opening '+space);
         await page.goto('https://smv.invalid/dashboard.html?space='+space,{waitUntil:'domcontentloaded'});
         await page.waitForLoadState('load');
         await page.waitForFunction(()=>document.title.endsWith(' · SMV'));
         await page.waitForSelector(selector,{state:'visible'});
         if(space!=='enquiries')assert.equal(await page.locator('.crm-main').isVisible(),false,space+' should hide enquiries');
         else {
           await page.waitForSelector('#smvMasterEnquiriesTable .crm-lead-row');
           await page.waitForSelector('#smvLead13ColumnFinalLayout',{state:'attached'});
           await page.evaluate(()=>{
             const food=document.querySelector('#smvMasterEnquiriesTable .lead-food-cell .inline-display');
             const status=document.querySelector('#smvMasterEnquiriesTable .crm-status-badge');
             food.textContent='Kids Birthday Party Dinner [Non-Veg]';
             status.textContent='Not Interested';
           });
           for(const desktop of [1280,1365,1440,1920]){
             await page.setViewportSize({width:desktop,height:844});
             await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
             const layout=await page.evaluate(()=>{
               const table=document.querySelector('#smvMasterEnquiriesTable');
               const row=table.querySelector('.crm-lead-row');
               const cells=[...row.cells],food=cells[9].querySelector('.inline-display'),status=cells[11].querySelector('.crm-status-badge');
               const rect=table.getBoundingClientRect();
               const contained=(node,cell)=>{const r=node.getBoundingClientRect(),c=cell.getBoundingClientRect();const ok=r.left>=c.left-1&&r.right<=c.right+1&&r.top>=c.top-1&&r.bottom<=c.bottom+1&&node.scrollWidth<=node.clientWidth+2&&node.scrollHeight<=node.clientHeight+2;if(!ok)console.log('Cell geometry',node.className,JSON.stringify({rect:r.toJSON(),cell:c.toJSON(),client:[node.clientWidth,node.clientHeight],scroll:[node.scrollWidth,node.scrollHeight]}));return ok;};
               return {columns:cells.length,right:rect.right,food:contained(food,cells[9]),status:contained(status,cells[11]),details:contained(cells[13].querySelector('button'),cells[13]),assign:contained(cells[14].querySelector('button'),cells[14]),foodWrap:getComputedStyle(food).whiteSpace};
             });
             assert.equal(layout.columns,15);
             assert(layout.right<=desktop+1,'Master table off screen '+desktop+': '+JSON.stringify(layout));
             assert(layout.food&&layout.status&&layout.details&&layout.assign,'Master cell clipping '+desktop+': '+JSON.stringify(layout));
             assert.equal(layout.foodWrap,'normal');
           }
           await page.setViewportSize({width:1365,height:844});
           console.log('PASS Master 15-column table, long food and status, visible actions at 1280–1920px');
         }
         assert.deepEqual(errors,[]);
         console.log('PASS standalone '+space);
       }
     }
     await page.goto('https://smv.invalid/employee/index.html');
     await page.waitForSelector('[data-match="42"]');
     assert.equal(await page.locator('#leadsBody td').count(),15);
     assert.equal(await page.locator('.assign-count').innerText(),'2');
     assert.match(await page.locator('#assignmentScope').innerText(),/enquiries assigned to you/);
     const sameEngine=await page.evaluate(()=>{
       const lead={event_date:'2031-08-11',occasion:'Wedding',preferred_area:'Sector 67',location:'Gurgaon',guests:150,budget_per_person:1000,food_preference:'Dinner [Veg]',indoor_preferred:true};
       const venue={venue_name:'Sample Hall',venue_type:'Hotel',area:'Sector 67',city:'Gurgaon',capacity_min:10,capacity_max:300,food_veg:true,indoor_available:true,event_types:['Wedding'],price_min_per_person:500,public_profile_details:{dinnerVeg:1600,spaces:[{kind:'Indoor Banquet Hall',name:'QA Hall',seated:170,floating:200}]}};
       const blocked=window.SMVMatchingEngine.score(lead,venue);
       venue.public_profile_details.dinnerVeg=900;
       const ready=window.SMVMatchingEngine.score(lead,venue);
       return {blocked:blocked.hardFail,price:ready.packagePrice,space:ready.matchedSpace?.name,cap:ready.effectiveCapacity};
     });
     assert.deepEqual(sameEngine,{blocked:true,price:900,space:'QA Hall',cap:200});
     for(const w of (width===1365?[1080,1280,1440,1365]:[320,760,820,390])){
       await page.setViewportSize({width:w,height:844});
       assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'overflow at '+w);
       for(const control of ['#logout','[data-action="details"]','[data-match="42"]']){
         const box=await page.locator(control).boundingBox();
         assert(box&&box.x>=0&&box.x+box.width<=w+1,control+' off screen at '+w);
       }
       if(w>=1080)assert.equal(await page.locator('#leadsBody td:visible').count(),15);
     }
     if(width===390){
       await page.click('[data-action="expand"]');
       assert.equal(await page.locator('#leadsBody td:visible').count(),15);
     }
     for(const [key,value] of Object.entries({location:'Delhi NCR',occasion:'Reception',source:'Referral',food_preference:'Both',status:'interested'})){
       const selector='#leadsBody select[data-field="'+key+'"]';
       await page.click(selector);
       await page.keyboard.press('Escape');
       assert.equal(await page.locator('dialog[open]').count(),0);
       await page.selectOption(selector,value);
       await page.waitForFunction(([k,v])=>window.updates.some(u=>u.p_id===42&&u.p_patch[k]===v),[key,value]);
       assert.equal(await page.locator('dialog[open]').count(),0);
     }
     assert.equal(await page.evaluate(()=>window.updates.length),5);
     // The new brief conflicts with the fixture inventory. Verify the block, then
     // restore the compatible event, city and menu using the real inline controls.
     await page.click('[data-match="42"]');
     await page.waitForSelector('.smv-desk[open]');
     assert.equal(await page.locator('.desk-option').count(),0);
     await page.click('.smv-desk [data-group="excluded"]');
     assert.equal(await page.locator('.desk-option input:disabled').count(),3);
     await page.click('.smv-desk .desk-close');
     for(const [key,value] of Object.entries({location:'Gurgaon',occasion:'Wedding',food_preference:'Veg'})){
       await page.selectOption('#leadsBody select[data-field="'+key+'"]',value);
     }
     await page.waitForFunction(()=>window.updates.length===8);
     await page.click('[data-comment=view]');
     await page.waitForSelector('#commentDialog[open]');
     await page.click('#closeComment');
     await page.click('[data-action=details]');
     await page.waitForSelector('#leadDialog[open]');
     await page.click('#cancelLead');
     if(width===390)await page.click('#toggleFilters');
     await page.selectOption('#workQueue','mine');
     await page.fill('#search','Sector 67');
     await page.click('#clearFilters');
     assert.equal(await page.inputValue('#workQueue'),'');
     assert.equal(await page.inputValue('#search'),'');
     console.log('PASS employee controls, versions, filters and table layout at '+width+'px');
     await page.click('[data-match="42"]');
     await page.waitForSelector('.smv-desk[open]');
     assert.equal(await page.locator('.desk-option').count(),2);
     assert.equal(await page.locator('.smv-desk img').count(),0);
     assert.match(await page.locator('.desk-stats').innerText(),/Best matches/);
     assert.match(await page.locator('.desk-option').first().innerText(),/data confidence/);
     assert.match(await page.locator('.desk-explanation').innerText(),/same evidence-based Smart Match engine/);
     await page.fill('.desk-filters input[type=search]','Not in this inventory');
     await page.click('.smv-desk [data-reset]');
     assert.equal(await page.locator('.desk-option').count(),2);
     await page.check('.desk-option input[value=a]');
     await page.fill('.desk-filters input[type=search]','Beta');
     await page.check('.desk-option input[value=b]');
     await page.click('.desk-approve');
     await page.waitForSelector('.smv-review');
     assert.equal(await page.locator('.smv-review th[scope=col]').count(),2);
     assert(await page.evaluate(()=>[...document.querySelectorAll('dialog[open]')].every(d=>d.getBoundingClientRect().right<=innerWidth+1&&d.getBoundingClientRect().bottom<=innerHeight+1)));
     assert.equal(await page.evaluate(()=>window.saved.length),0);
     assert.equal(await page.locator('.smv-review .desk-approve-wa').isDisabled(),true);
     if(width===390){
       await page.check('[data-wa-consent]');
       await page.click('.smv-review .desk-approve-wa');
       await page.waitForSelector('[aria-label="Customer WhatsApp draft"]');
       const draft=new URL(await page.locator('.desk-wa').getAttribute('href'));
       assert.equal(draft.hostname,'wa.me');assert.equal(draft.pathname,'/919999999999');
       assert.match(draft.searchParams.get('text'),/1\. Alpha <img> — https:\/\/selectmyvenue.com\/venue.html\?id=a/);
       assert.match(draft.searchParams.get('text'),/2\. Beta — https:\/\/selectmyvenue.com\/venue.html\?id=b/);
       await page.click('[aria-label="Customer WhatsApp draft"] .desk-close'); // Never open or send real WhatsApp.
     }else await page.click('.smv-review .desk-approve');
     await page.waitForFunction(()=>window.saved.length===1);
     assert.deepEqual(await page.evaluate(()=>window.saved[0].ids),['a','b']);
     await page.evaluate(async()=>{window.access='none';await document.getElementById('refresh').onclick();});
     assert.equal(await page.locator('[data-match]').count(),0);
     assert.equal(await page.locator('.assign-count').count(),0);
     assert.match(await page.locator('#assignmentScope').innerText(),/Assignment access is off/);
     assert.equal(await page.locator('[data-quick-filter="assigned"]').isVisible(),false);
     assert.deepEqual(errors,[]);
     console.log('PASS workspaces, assignments, comparison and permission revocation at '+width+'px');
   }finally{await page.close();}
 }
}

