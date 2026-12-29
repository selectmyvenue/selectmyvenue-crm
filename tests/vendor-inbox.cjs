const {JSDOM}=require('jsdom');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const read=f=>fs.readFileSync(path.join(__dirname,'..',f),'utf8');
const vendor={id:98,customer_name:'Vendor',location:'Gurgaon',occasion:'Vendor Registration',vendor_meta_id:'10001234',source:'Meta Ads - Vendor Form',status:'new',requirements:'Business name: <img src=x>\nService: Decor',created_at:'2026-12-28T01:00Z'};
const customer={id:99,customer_name:'Customer',occasion:'Wedding',location:'Delhi',source:'Website',status:'new'};
const owner={...customer,id:100,customer_name:'Venue',occasion:'Venue Owner Listing',source:'Meta Ads - Venue Owner Form'};
const wait=()=>new Promise(resolve=>setTimeout(resolve,40));
(async()=>{
 const dom=new JSDOM(read('dashboard.html'),{url:'https://crm.selectmyvenue.com/dashboard.html?space=vendor-leads',runScripts:'outside-only'});
 const w=dom.window,d=w.document,src=read('crm-core.js');
 w.eval(src.slice(0,src.indexOf('/* =========================================================\n   START'))+'\nwindow.test={rows(v){allLeads=v;applyFilters()},openLeadModal,matchesWorkView,search(v){currentSearch=v;applyFilters()}};');
 const api=w.test,sel=d.getElementById('smvIntake');
 api.rows([vendor,customer,owner]);
 assert.equal(sel.value,'vendors');assert.equal(d.querySelectorAll('#leadsTableBody tr').length,1);
 assert.equal(d.querySelectorAll('#leadsTableBody td').length,15);
 assert(!d.querySelector('#leadsTableBody [data-action="assign-venue"]'));
 assert(!api.matchesWorkView(vendor,'brief'));assert(!api.matchesWorkView(vendor,'ready'));
 assert.equal(d.querySelector('#smvVendorLink').textContent,'Vendor Leads · 1');
 api.search('SMV-98');assert(d.querySelector('[data-lead-id="98"]'));api.search('');
 api.openLeadModal(98);
 assert.equal(d.getElementById('leadModal').dataset.kind,'vendor');
 assert.equal(d.querySelector('[data-vendor-answers]').textContent,vendor.requirements);
 assert(!d.querySelector('[data-vendor-answers] img'));assert(d.getElementById('detailEventType').disabled);assert.equal(d.getElementById('detailEventType').value,'Vendor Registration');
 for(const [key,id] of [['venues','100'],['customers','99'],['vendors','98']]){
  sel.value=key;sel.dispatchEvent(new w.Event('change'));assert.equal(d.querySelector('#leadsTableBody tr').dataset.leadId,id);
 }
 sel.value='all';sel.dispatchEvent(new w.Event('change'));
 assert.equal(d.querySelectorAll('#leadsTableBody tr').length,3);
 assert(d.querySelector('[data-lead-id="99"] [data-action="assign-venue"]'));
 api.openLeadModal(99);
 assert(d.querySelector('[data-vendor-intake]').hidden); assert(!d.getElementById('detailEventType').disabled);
 const calls=[];let activated=false;
 w.getSupabaseClient=()=>({rpc:async (n,a)=>{
    assert.equal(n,'smv_vendor_alert_preference');calls.push(a.p_action);
    if(a.p_action==='enable')activated=true;
    if(a.p_action==='disable')activated=false;
    return {data:{enabled:activated,suffix:'0123'}};
 }});
 w.eval(read('vendor-alert-controls.js'));
 w.dispatchEvent(new w.CustomEvent('crm:sync',{detail:{state:'ready'}}));await wait();
 assert(!d.getElementById('vendorAlerts').hidden);
 w.confirm=()=>false;d.querySelector('#vendorAlerts [data-toggle]').click();await wait();
 assert.deepEqual(calls,['status']);
 w.confirm=()=>true;d.querySelector('#vendorAlerts [data-toggle]').click();await wait();
 assert.equal(calls[1],'enable');assert.equal(d.querySelector('#vendorAlerts [data-toggle]').textContent,'Turn off alerts');
 d.querySelector('#vendorAlerts [data-toggle]').click();await wait();assert.equal(calls[2],'disable');
 console.log('PASS masked admin status, cancel, opt in, opt out with mock RPC');
 w.close();console.log('PASS Master category, reference search, lead isolation, 15 columns, assignment guards and safe detail rendering');
 const emp=new JSDOM(read('employee/index.html'),{url:'https://crm.selectmyvenue.com/employee/',runScripts:'outside-only'});
 const win=emp.window,doc=win.document;
 const seen=[];
 const client={auth:{async getSession(){return {data:{session:{access_token:'fixture'}}}},async getUser(){return {data:{user:{id:'agent'}}}},onAuthStateChange(){}},
 realtime:{async setAuth(){}},channel(){return {on(){return this},subscribe(){return this}}},from(t){
   const q={select(){return q},eq(){return q},or(){return q},not(...args){seen.push(args);return q},order(){return q},range(){return q},async single(){return {data:t==='staff_profiles'?{full_name:'Test',role:'agent',is_active:true}:vendor}},then(resolve){resolve({count:1,data:t==='customer_enquiries'?[vendor]:[]})}};return q;
 }};
 win.supabase={createClient:()=>client};win.HTMLDialogElement.prototype.showModal=function(){this.open=true};
 win.eval(read('employee/common.js'));win.eval(read('employee/employee.js'));await wait();
 const queue=doc.getElementById('workQueue');queue.value='vendors';queue.dispatchEvent(new win.Event('input',{bubbles:true}));await wait();
 assert(seen.some(x=>x.join('|')==='vendor_meta_id|is|'));assert(!seen.some(x=>x[0]==='status'));
 assert.equal(doc.querySelectorAll('#leadsBody td').length,15);
 assert(!doc.querySelector('#leadsBody [data-match]'));
 doc.querySelector('#leadsBody .details').click();await wait();
 assert.equal(doc.querySelector('#leadDialog').dataset.kind,'vendor');
 assert(!doc.querySelector('[data-vendor-answers] img'));
 assert(doc.querySelector('#field_occasion').disabled);
 win.close();console.log('PASS Employee server filter, permissions, details and venue action isolation');
})().catch(e=>{console.error(e);process.exit(1)});
