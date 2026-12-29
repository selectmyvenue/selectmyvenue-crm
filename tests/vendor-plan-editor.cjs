const {JSDOM}=require('jsdom'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const read=f=>fs.readFileSync(path.join(__dirname,'..',f),'utf8');
const wait=()=>new Promise(r=>setTimeout(r,25));
const choices=['free','basic','premium','platinum'].map((id,i)=>({id,title:id[0].toUpperCase()+id.slice(1),monthly:[0,299,499,999][i],yearly:[0,2999,4999,9999][i],fits:true,photos:[3,10,25,50][i],packages:[1,3,5,10][i]}));
async function run({review='pending',term='monthly',tier='premium',mode='publish',locked=false}={}){
 const dom=new JSDOM(read('vendor-desk.html'),{url:'https://crm.selectmyvenue.com/vendor-desk.html',runScripts:'outside-only'});
 const w=dom.window,d=w.document,$=id=>d.getElementById(id);
 const vendor={id:'fixture',business:'Fixture',category:'Photos',city:'Delhi',account_id:'v',plan:'free',term:'monthly',price:0,review,revision:10,profile:{area:'Delhi',events:[],packages:[]},payment:'free'};
 const calls=[];
 w.HTMLDialogElement.prototype.showModal=function(){this.open=true}; w.HTMLDialogElement.prototype.close=function(){this.open=false};
 w.HTMLElement.prototype.scrollIntoView=function(){};
 w.confirm=()=>true;w.SMV={el:$,date:()=>'-',esc:x=>String(x||''),client:{auth:{onAuthStateChange(){},async getSession(){return {data:{session:{user:{id:'admin'},access_token:'fixture'}}}}}}};
 w.fetch=async(u,opts)=>{
   const action=new URL(u).searchParams.get('action');calls.push([action,JSON.parse(opts.body)]);
   const data=action==='queue'?{rows:[vendor],requests:[]}:action==='review'?{card:vendor,photos:[],receipts:[],choices:locked?[]:choices}:{review:mode==='publish'?'approved':'payment_pending',plan:tier};
   return {ok:true,json:async()=>data};
 };
 w.eval(read('vendor-desk.js'));await wait();d.querySelector('[data-review]').click();await wait();
 if(locked){assert(!$('planReview'));w.close();return}
 assert.equal($('finalPlan').value,'free');
 assert.equal($('finalPlan').options.length,4);
 $('finalPlan').value=tier;$('finalPlan').dispatchEvent(new w.Event('change'));
 const f=$('planReview'),paid=tier!=='free';
 if(paid){
  $('finalTerm').value=term;$('finalTerm').dispatchEvent(new w.Event('change'));
  assert.equal($('finalStep').value,'prepare');assert(!f.elements.reference);
  $('finalStep').value=mode;$('finalStep').dispatchEvent(new w.Event('change'));
 }
 const expectation=choices.find(p=>p.id===tier)[term];
 assert(!f.checkValidity());f.elements.checked.checked=true;
 if(paid&&mode==='publish'){
   assert(!f.checkValidity());f.elements.reference.value='REF-12345';f.elements.received.checked=true;f.elements.amount.value=expectation+10;assert(!f.checkValidity());
   f.elements.amount.value=expectation;
 }
 assert(f.checkValidity());$('savePlan').click();await wait();
 const submissions=calls.filter(x=>x[0]==='admin-plan');assert.equal(submissions.length,1);
 const b=submissions[0][1];assert.equal(b.plan,tier);assert.equal(b.price,expectation);assert.equal(b.term,term);assert.equal(b.revision,10);assert.equal(b.mode,mode);
 assert.equal(b.received,paid&&mode==='publish');assert(!$('modal').open);w.close();
}
(async()=>{await run();await run({tier:'free'});await run({term:'yearly',tier:'platinum',mode:'prepare'});await run({tier:'basic',review:'approved'});await run({locked:true});console.log('PASS vendor plan selector, free, direct paid activation, deferred approval, upgrade, payment lock');})().catch(e=>{console.error(e);process.exit(1)});
