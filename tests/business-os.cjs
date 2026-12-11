const {JSDOM}=require('jsdom');
// jsdom does not implement browser scrolling; keep navigation assertions deterministic.

const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const root=path.join(__dirname,'..');
const html=fs.readFileSync(path.join(root,'dashboard.html'),'utf8');
const script=fs.readFileSync(path.join(root,'smv-business-os.js'),'utf8');
const css=fs.readFileSync(path.join(root,'smv-business-os.css'),'utf8');
assert(html.includes('smv-business-os.css')&&html.includes('smv-business-os.js'),'dashboard loads Business OS assets');
assert(css.includes('max-height: calc(100dvh - max(104px'),'Account workspace menu is viewport-bounded and scrollable');
assert(css.includes('overflow-y: auto !important'),'Account workspace menu supports vertical scrolling');
assert(script.includes('event.key!=="Escape"'),'Escape closes the Account menu');
assert(script.includes('accountPanel?.contains(event.target)'),'clicks inside the Account panel do not dismiss it');

assert(css.includes('@media(max-width:600px)'),'hub has a narrow-phone layout');
const dom=new JSDOM(html,{url:'https://crm.selectmyvenue.com/dashboard.html',runScripts:'outside-only',pretendToBeVisual:true});
dom.window.HTMLElement.prototype.scrollIntoView=function(){};
const w=dom.window,d=w.document;
w.eval(script);d.dispatchEvent(new w.Event('DOMContentLoaded'));
assert.equal(d.querySelectorAll('#smvBusinessOS').length,0,'no oversized Business OS dashboard on the lead homepage');
const hub=d.getElementById('smvBusinessOSHub');
assert(hub,'feature hub mounts');
assert(hub.hidden,'feature hub stays off the homepage by default');
assert(d.getElementById('smvAccountBusinessOSBtn'),'Account menu exposes Business OS');
assert(d.getElementById('smvAccountBusinessIntelligenceBtn'),'Account menu exposes Business Intelligence');
for(const action of ['operations','matching','customer360','partner','trust','venues'])assert(d.querySelector('[data-smv-account-action="'+action+'"]'),'Account menu exposes '+action+' workspace');
assert(!d.querySelector('.crm-top-nav #smvBusinessIntelligenceBtn'),'Business Intelligence is not a top-level header item');
assert.equal(hub.querySelectorAll('.smv-hub-card').length,9,'all nine distinct feature destinations are present');
const search=d.getElementById('smvHubSearch'),category=d.getElementById('smvHubCategory');
search.value='billing';search.dispatchEvent(new w.Event('input'));assert.equal(hub.querySelectorAll('.smv-hub-card:not([hidden])').length,1);
search.value='not-a-tool';search.dispatchEvent(new w.Event('input'));assert.equal(d.getElementById('smvHubEmpty').hidden,false);
search.value='';search.dispatchEvent(new w.Event('input'));category.value='inventory';category.dispatchEvent(new w.Event('change'));assert.equal(hub.querySelectorAll('.smv-hub-card:not([hidden])').length,2);
category.value='all';category.dispatchEvent(new w.Event('change'));assert.equal(hub.querySelectorAll('.smv-hub-card:not([hidden])').length,9);
d.getElementById('smvAccountBusinessOSBtn').click();
assert.equal(hub.hidden,false,'Account menu Business OS button opens the hub');
assert.equal(d.querySelector('.crm-main').hidden,true,'opening the hub hides the lead workspace without removing it');
hub.querySelector('[data-hub-action="home"]').click();
assert.equal(hub.hidden,true,'back action closes the hub');
assert.equal(d.querySelector('.crm-main').hidden,false,'back action restores Customer Enquiries');
const tool=d.createElement('section');tool.id='smvCustomer360';d.body.appendChild(tool);w.SMVBusinessOS.showLeads();assert.equal(tool.hidden,true,'return navigation closes other tools');
const mobileMenu=d.createElement('div');mobileMenu.id='smvMobileMoreMenu';mobileMenu.className='smv-mobile-more-menu';mobileMenu.innerHTML='<button data-smv-more="venues">Venues</button>';d.body.appendChild(mobileMenu);
d.defaultView.MutationObserver; 
// The mutation observer adds a phone-menu entry when the mobile More menu is created.
returnPromise();
function returnPromise(){return new Promise(resolve=>w.requestAnimationFrame(()=>{assert(mobileMenu.querySelector('[data-smv-more="business-os"]'),'phone More menu exposes Business OS');mobileMenu.querySelector('[data-smv-more="business-os"]').click();assert.equal(hub.hidden,false,'phone More menu opens Business OS');console.log('PASS Business OS hub: lead-first homepage, desktop launcher, all feature cards, return navigation and mobile More access');resolve();}));}
