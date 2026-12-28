const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const read=p=>fs.readFileSync(path.join(__dirname,'..',p),'utf8');
const source=read('smv-vendor-offer.js');
const url='https://selectmyvenue.com/vendors.html?utm_source=smv_crm&utm_medium=referral&utm_campaign=vendor_discovery';
function fixture(clipboard){
  let click; const field={hidden:true,value:'',focused:false,selected:false,focus(){this.focused=true;},select(){this.selected=true;}};
  const status={textContent:''};
  const panel={querySelector:s=>s.includes('-text')?field:status};
  const button={closest:s=>panel};
  vm.runInNewContext(source,{document:{addEventListener(type,fn){assert.equal(type,'click');click=fn;}},navigator:{clipboard}});
  return {field,status,click:()=>click({target:{closest:()=>button}}),other:()=>click({target:{closest:()=>null}})};
}
test('Both role workspaces include the opt-in action and correct paths',()=>{
  for(const file of ['dashboard.html','employee/index.html']){
    const html=read(file); assert.match(html,/data-smv-vendor-offer-copy/);
    assert.match(html,/type="button" data-smv-vendor-offer-copy/);
    assert.match(html,/data-smv-vendor-offer-status role="status"/);
    assert.match(html,/smv-vendor-offer\.js\?v=20261228/);
    assert.match(html,/smv-vendor-offer\.css\?v=20261228/);
    assert.match(html,/Share only with interested customers; respect opt-outs/);
    assert.ok(html.includes(url.replaceAll('&','&amp;')));
  }
});
test('Copy explicitly and without customer data or auto-send',async()=>{
  let copied=''; const f=fixture({writeText:async t=>{copied=t;}});
  await f.other(); assert.equal(copied,''); await f.click();
  assert.ok(copied.includes(url)); assert.match(copied,/photography, decor, bridal makeup, catering, DJs/);
  assert.match(copied,/only if you need one/); assert.equal(f.field.hidden,true); assert.match(f.status.textContent,/Copied/);
  assert.doesNotMatch(source,/fetch\s*\(|\.rpc\s*\(|\.insert\s*\(|\.update\s*\(|wa\.me|window\.open|customer_name|customer_phone/);
});
test('Selection fallback when clipboard is denied or unavailable',async()=>{
  for(const clipboard of [{writeText:async()=>{throw Error('denied');}},undefined]){
    const f=fixture(clipboard); await f.click();
    assert.equal(f.field.hidden,false); assert.ok(f.field.selected&&f.field.focused);
    assert.ok(f.field.value.includes(url)); assert.match(f.status.textContent,/Copy the selected message/);
  }
});
