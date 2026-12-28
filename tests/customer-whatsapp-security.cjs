const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const path=require('node:path');
const root=path.join(__dirname,'..');
const read=p=>fs.readFileSync(path.join(root,p),'utf8');
const source=read('crm-customer-whatsapp.js');
const number='919876543210';
const lead={id:1,mobile:'+91 98765 43210',status:'new',call_outcome:'Contacted'};
function setup(status={enabled:true,test_available:true,test_last4:'1234'}){
 const els=Object.fromEntries(['smvCustomerWA','smvWAConsent','smvWALabel','smvWATest','smvWAResult'].map(id=>[id,{hidden:false,disabled:false,checked:false,dataset:{},addEventListener(type,fn){this.click=fn}}]));
 const calls=[],prompts=[];
 let approval=true;
 const w={confirm(s){prompts.push(s);return approval},smvGetAssignmentSelection:()=>['a']};
 const db={rpc:async(name,args)=>{calls.push({name,args});return name==='smv_customer_wa_status'?{data:status}:name==='smv_assign_with_customer_wa'?{data:{created:['a'],reactivated:[]}}:{data:null}}};
 vm.runInNewContext(source,{document:{getElementById:id=>els[id],querySelectorAll:()=>[]},window:w,setTimeout:()=>{}});
 return {els,wa:w.smvCustomerWA,db,calls,prompts,decline:()=>approval=false};
}
test('customer sends normalized complete number, only after explicit consent and verification',async()=>{
 const s=setup();await s.wa.open(lead,s.db);
 assert.equal(s.els.smvWAConsent.checked,false);assert.equal(s.wa.capture(lead,['a']),null);
 s.els.smvWAConsent.checked=true;const ctx=s.wa.capture(lead,['a']);
 assert.match(s.prompts[0],/\+91 98765 43210/);await s.wa.save(ctx,['a'],null);
 const send=s.calls.find(c=>c.name==='smv_assign_with_customer_wa');assert.equal(send.args.p_mobile,number);assert.equal(send.args.p_enquiry,'1');assert.equal(send.args.p_consent,true);
});
test('cancel, stale lead, changed number, closed lead, wrong number and hidden modal block send',async()=>{
 for(const change of [{id:2},{mobile:'9876543211'},{status:'Closed'},{call_outcome:'wrong number'}]){
  const s=setup();await s.wa.open(lead,s.db);s.els.smvWAConsent.checked=true;
  assert.throws(()=>s.wa.capture({...lead,...change},['a']),/Reopen/);
  assert.equal(s.calls.filter(c=>c.name==='smv_assign_with_customer_wa').length,0);
 }
 const s=setup();await s.wa.open(lead,s.db);s.els.smvWAConsent.checked=true;s.decline();assert.throws(()=>s.wa.capture(lead,['a']),/cancelled/);assert.equal(s.els.smvWAConsent.checked,false);
 const t=setup();await t.wa.open(lead,t.db);t.els.smvWAConsent.checked=true;const ctx=t.wa.capture(lead,['a']);t.wa.close();await assert.rejects(t.wa.save(ctx,['a'],null),/changed/);
});
test('invalid, ambiguous, foreign and empty customer number rejected',async()=>{
 for(const mobile of ['98765 43210 / 98765 43211','1234567890','+1 9876543210','987654321O','']){
  const s=setup();await s.wa.open({...lead,mobile},s.db);assert.equal(s.els.smvWAConsent.disabled,true);
 }
});
test('owner test suffix not hardcoded and old recipient mismatch is visible',async()=>{
 const s=setup({enabled:true,test_available:true,test_last4:'5555',state:'accepted',at:'2026-12-28T06:35:00Z',recipient_current:false});
 await s.wa.open(lead,s.db);assert.equal(s.els.smvWATest.textContent,'Owner test •5555');assert.match(s.els.smvWAResult.textContent,/Previous message used a different/);
 s.decline();await s.els.smvWATest.click();assert.match(s.prompts[0],/owner number ending 5555/);
 assert.equal(s.calls.filter(c=>c.name==='smv_test_customer_wa_batch').length,0);
 const t=setup({enabled:true,test_available:true});await t.wa.open(lead,t.db);assert.equal(t.els.smvWATest.hidden,true);
});
test('Meta receipt correlation, no success on ambiguous or mismatching recipient',async()=>{
 const {classifyReceipt}=await import('../supabase/functions/smv-assignment-whatsapp/receipt.mjs');
 const good={ok:true,status:200,data:{contacts:[{input:number,wa_id:number}],messages:[{id:'wamid.test',message_status:'accepted'}]}};
 assert.equal(classifyReceipt(good,number).state,'accepted');
 for(const contacts of [[{input:'+919876543211',wa_id:number}],[{input:number,wa_id:'919876543211'}],[],undefined,[{input:number,wa_id:'account-id'}]]){
  const got=classifyReceipt({...good,data:{...good.data,contacts}},number);assert.equal(got.state,'unknown');assert.equal(got.receiptId,'wamid.test');assert.notEqual(got.recipientCheck,'matched');
 }
 assert.equal(classifyReceipt({ok:false,status:400,data:{}},number).state,'failed');
 assert.equal(classifyReceipt({ok:false,status:503,data:{}},number).state,'unknown');
});
test('Manual customer draft validates number and partner action is explicitly named',()=>{
 const code=read('crm-core.js'), fn=code.match(/function getCustomerWhatsAppNumber\(mobile\) \{[\s\S]*?\n\}/)[0];
 const n=vm.runInNewContext(fn+';getCustomerWhatsAppNumber');
 assert.equal(n('+91 98765 43210'),number);assert.equal(n('1234567890'),'');assert.equal(n('9876543210 abc'),'');
 assert.match(read('dashboard.html'),/Assign \+ Partner WhatsApp/);
 assert.match(read('crm-employee-integration.js'),/Assign \+ Partner WhatsApp/); assert.match(read('crm-employee-integration.js'),/Open manual PARTNER WhatsApp draft/);
 assert.match(read('employee/assignment.js'),/Confirm this is the customer’s WhatsApp number/);
});
