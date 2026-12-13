import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';

// The browser is fully offline for these scenarios. Only synthetic records are used.
function simulate(){
 const lead={id:42,customer_name:'Example customer',status:'new',assigned_to:'agent',preferred_area:'Sector 67',location:'Gurgaon',guests:120,occasion:'Wedding',event_date:'2031-08-11',budget_per_person:1000,food_preference:'Veg'};
 const venue={city:'Gurugram',area:'Sector 67',food_veg:true,price_min_per_person:850,capacity_min:100,capacity_max:200,venue_type:'Hotel',event_types:['Wedding'],updated_at:'v1'};
 window.saved=[];
 const data={user:{id:'agent'},session:{user:{id:'agent'}}};
 const client={
   auth:{getSession:async()=>({data}),getUser:async()=>({data}),onAuthStateChange(){}},
   realtime:{setAuth:async()=>{}},
   channel:()=>({on(){return this;},subscribe(){return this;}}),removeChannel(){},
   from(table){
     return {select(){return this;},eq(){return this;},order(){return this;},range(){return this;},in(){return this;},neq(){return this;},limit(){return this;},gte(){return this;},not(){return this;},is(){return this;},lt(){return this;},lte(){return this;},gt(){return this;},or(){return this;},
       single:async()=>({data:{full_name:'Agent',is_active:true,role:'agent'}}),
       then(resolve){resolve({data:table==='customer_enquiries'?[lead]:[],count:1});}};
   },
   async rpc(name,args){
     if(name==='smv_is_active_staff'||name==='is_crm_staff')return {data:true};
     if(name!=='smv_team_assignment'){
       if(location.pathname.endsWith('/dashboard.html'))return {data:[]};
       throw Error('Unexpected request '+name);
     }
     if(args.p_action==='status')return {data:{scope:window.access||'own',assigned:0,all:1,new:1}};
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
     assert.equal(await page.locator('#desks a[target="_blank"][rel="noopener"]').count(),14);
     assert.equal(await page.locator('#desks a[href="employee/index.html"]').count(),1);
     assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
     await page.fill('#find','billing');
     assert.equal(await page.locator('#desks a').count(),1);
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
         else await page.waitForSelector('#leadsTableBody tr');
         assert.deepEqual(errors,[]);
         console.log('PASS standalone '+space);
       }
     }
     await page.goto('https://smv.invalid/employee/index.html');
     await page.click('[data-match="42"]');
     assert.equal(await page.locator('.desk-option').count(),2);
     assert.equal(await page.locator('.smv-desk img').count(),0);
     await page.check('.desk-option input[value=a]');
     await page.fill('.desk-filters input[type=search]','Beta');
     await page.check('.desk-option input[value=b]');
     await page.click('.desk-approve');
     await page.waitForSelector('.smv-review');
     assert.equal(await page.locator('.smv-review th[scope=col]').count(),2);
     assert(await page.evaluate(()=>[...document.querySelectorAll('dialog[open]')].every(d=>d.getBoundingClientRect().right<=innerWidth+1&&d.getBoundingClientRect().bottom<=innerHeight+1)));
     assert.equal(await page.evaluate(()=>window.saved.length),0);
     await page.click('.smv-review .desk-approve');
     await page.waitForFunction(()=>window.saved.length===1);
     assert.deepEqual(await page.evaluate(()=>window.saved[0].ids),['a','b']);
     await page.evaluate(async()=>{window.access='none';await document.getElementById('refresh').onclick();});
     assert.equal(await page.locator('[data-match]').count(),0);
     assert.deepEqual(errors,[]);
     console.log('PASS workspaces, assignments, comparison and permission revocation at '+width+'px');
   }finally{await page.close();}
 }
}
