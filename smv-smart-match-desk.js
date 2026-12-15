/* SMV Smart Match Desk V3 — deterministic, explainable, read-only matching workspace.
   No writes to customer_enquiries, venue assignments or partner data. */
(function(){
"use strict";
const $=(s,r=document)=>r.querySelector(s);
const esc=v=>String(v==null?"":v).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const norm=v=>String(v||"").normalize("NFKD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/[^a-z0-9]+/g," ").trim();
const closed=new Set(["booked","converted","lost","closed","cancelled","not interested"]);
let mounted=false,loading=false,leads=[],venues=[],selected=null,results=[],channel=null;
function sharedEngine(){const engine=window.SMVMatchingEngine;if(!engine)throw new Error("Shared matching engine is not ready. Reload CRM and retry.");return engine;}
function adaptMatch(lead,venue,m){
 const engine=sharedEngine(),verified=norm(venue.venue_status)==="approved"&&norm(venue.verification_status)==="verified";
 const planBlocked=["paused","cancelled"].includes(norm(venue.plan_status));
 const cap=Number(m.effectiveCapacity??venue.capacity_max)||0,min=Number(venue.capacity_min)||0,guests=Number(m.spec?.guests)||0;
 const pp=Number(m.packagePrice||venue.price_min_per_person)||0,budget=Number(m.spec?.budget)||((Number(m.spec?.totalBudget)||0)/Math.max(1,guests));
 const blockers=[...(!verified?["Venue is not both approved and verified"]:[]),...(planBlocked?["Partner plan is paused or cancelled"]:[]),...(m.hardFail?m.warnings.filter(w=>/mismatch|exceeds/i.test(w)):[])];
 const warnings=[...new Set([...m.warnings,...engine.readiness(lead,venue),...(budget&&Number(venue.price_max_per_person)>budget?["Some packages may exceed budget; confirm the final quote"]:[])])];
 return {score:m.score,confidence:m.dataConfidence,briefCompleteness:m.briefCompleteness,criticalMissing:m.criticalMissing||[],verified,eligible:verified&&!planBlocked&&!m.hardFail&&!m.insufficient,reasons:m.reasons,warnings,blockers,capacity:cap||null,capacityFit:guests>0&&cap>=guests&&(!min||guests>=min),pricePerPerson:pp||null,priceFit:!!pp&&!!budget&&pp<=budget,locationFit:m.locationMatch,tier:engine.tier(m),distanceKm:m.distanceKm,distanceMode:m.distanceMode,availability:"confirmation_required"};
}
function scoreVenue(lead,venue){return adaptMatch(lead,venue,sharedEngine().score(lead,venue));}
function rank(lead,items){return sharedEngine().rank(lead,items).map(({v,m})=>({venue:v,match:adaptMatch(lead,v,m)}));}
async function loadEligibleVenues(db){
 const hidden=await db.rpc("smv_assignment_hidden_venue_ids");
 if(hidden.error||!Array.isArray(hidden.data))throw hidden.error||new Error("Cannot verify assignment exclusions. Retry.");
 const exclusions=new Set(hidden.data.map(String));
 const result=await db.rpc("smv_assignment_venues");
 let rows=result.data;
 if(result.error||!Array.isArray(rows)){
   const fallback=await db.from("venues").select("*").eq("venue_status","approved").eq("verification_status","verified").order("venue_name",{ascending:true});
   if(fallback.error)throw fallback.error;
   rows=fallback.data||[];
 }
 return rows.filter(v=>!exclusions.has(String(v.id))&&norm(v.venue_status)==="approved"&&norm(v.verification_status)==="verified"&&!["paused","cancelled"].includes(norm(v.plan_status)));
}
function fmt(n){return new Intl.NumberFormat("en-IN").format(Number(n)||0);}
function setNav(){document.querySelectorAll(".crm-top-nav .crm-nav-item").forEach(x=>{const a=x.id==="smvBusinessOSHubBtn";x.classList.toggle("active",a);if(a)x.setAttribute("aria-current","page");else x.removeAttribute("aria-current");});}
function openHub(){const sec=$("#smvSmartMatchDesk");if(sec)sec.hidden=true;window.SMVBusinessOS?.open?.();const hub=$("#smvBusinessOSHub");if(hub)hub.hidden=false;setNav();}
function open(){mount();[".crm-main","#venueManagementSection","#smvBusinessOSHub","#smvBusinessIntelligence","#smvGrowthQualityCentre","#smvLiveOperations"].forEach(s=>{const e=$(s);if(e)e.hidden=true;});$("#smvSmartMatchDesk").hidden=false;setNav();$("#smvSmartMatchDesk").scrollIntoView({behavior:"smooth",block:"start"});load();}
function back(){const s=$("#smvSmartMatchDesk");if(s)s.hidden=true;const h=$("#smvBusinessOSHub");if(h){h.hidden=false;setNav();h.scrollIntoView({behavior:"smooth",block:"start"});}}
function mount(){
 if(mounted)return;const hub=$("#smvBusinessOSHub");if(!hub)return;
 const grid=$(".smv-hub-grid",hub);
 if(grid&&!$("#smvSmartMatchCard")){const c=document.createElement("button");c.type="button";c.id="smvSmartMatchCard";c.className="smv-hub-card smv-smart-match-launcher";c.innerHTML='<span class="smv-hub-icon">✦</span><strong>Smart Match Desk V3</strong><small>Explainable venue ranking, hard-fit checks, data confidence and availability verification</small><em>Open matching workspace →</em>';c.addEventListener("click",open);grid.appendChild(c);}
 if(!$("#smvSmartMatchDesk")){const s=document.createElement("section");s.id="smvSmartMatchDesk";s.hidden=true;s.setAttribute("aria-label","SMV Smart Match Desk");s.innerHTML=
 '<header class="smv-match-head"><div><div class="smv-match-kicker">SMV · INTELLIGENT VENUE DISCOVERY</div><h1>Smart Match <span>Desk V3</span></h1><p>Rank approved and verified venues against real customer requirements. Every recommendation explains its evidence and unknowns.</p></div><div><button type="button" data-match="refresh">↻ Refresh data</button> <button type="button" data-match="back">← Business OS</button></div></header>'+
 '<div id="smvMatchStatus" class="smv-match-status" role="status">Connect to your authorised CRM session to load matching data.</div>'+
 '<div class="smv-match-layout"><aside class="smv-match-panel"><h2>Customer requirement</h2><label for="smvMatchLead">Select open customer enquiry</label><select id="smvMatchLead"><option value="">Choose enquiry…</option></select><div id="smvMatchBrief" class="smv-match-brief">Select an enquiry to see its recorded requirements.</div><p class="smv-match-note">This workspace reads existing enquiry fields. It does not edit customer records.</p></aside>'+
 '<main class="smv-match-panel"><div class="smv-match-results-head"><div><h2>Recommended venues</h2><p id="smvMatchCount">Select an enquiry to calculate matches.</p></div><label><input type="checkbox" id="smvMatchStrict" checked> Require listed capacity fit</label></div><div id="smvMatchResults" class="smv-match-results"><div class="smv-match-empty">Choose an enquiry to calculate recommendations.</div></div></main></div>'+
 '<footer class="smv-match-foot">Shared with original Smart Venue Matches. Match scores are rule-based indicators, not guarantees. This read-only desk uses saved coordinates; open original assignment for live road-distance preparation. Only approved + verified venues are included. Missing prices, capacity, facilities and event-date availability must be confirmed with the venue. No automatic assignment, customer message or booking is made.</footer>';
 document.body.appendChild(s);
 s.addEventListener("click",e=>{const leadBtn=e.target.closest("[data-open-lead]");if(leadBtn){const id=leadBtn.dataset.openLead;const section=$("#smvSmartMatchDesk"),main=$(".crm-main"),hub=$("#smvBusinessOSHub"),venue=$("#venueManagementSection");if(section)section.hidden=true;if(hub)hub.hidden=true;if(venue)venue.hidden=true;if(main)main.hidden=false;document.querySelectorAll(".crm-top-nav .crm-nav-item").forEach(x=>{const active=x.id==="crmLeadManagementBtn";x.classList.toggle("active",active);if(active)x.setAttribute("aria-current","page");else x.removeAttribute("aria-current");});if(typeof window.openLeadModal==="function")window.openLeadModal(String(id));else $("#leadManagementSection")?.scrollIntoView({behavior:"smooth",block:"start"});return;}const b=e.target.closest("[data-match]");if(!b)return;if(b.dataset.match==="back")back();if(b.dataset.match==="refresh")load(true);});
 $("#smvMatchLead")?.addEventListener("change",e=>{selected=leads.find(x=>String(x.id)===e.target.value)||null;render();});
 $("#smvMatchStrict")?.addEventListener("change",render);
 }
 mounted=true;
}
function render(){
 const brief=$("#smvMatchBrief"),out=$("#smvMatchResults"),count=$("#smvMatchCount");if(!selected){brief.textContent="Select an enquiry to see its recorded requirements.";out.innerHTML='<div class="smv-match-empty">Choose an enquiry to calculate recommendations.</div>';count.textContent="Select an enquiry to calculate matches.";return;}
 const spec=sharedEngine().requirements(selected);
 const facts=[["Event",spec.occasion],["Date",selected.event_date],["Guests",spec.guests],["Area",spec.location],["Budget/person",spec.budget?"₹"+fmt(spec.budget):null],["Food",spec.veg&&spec.nonveg?"Veg & Non-Veg":spec.nonveg?"Non-Veg":spec.veg?"Veg":selected.food_preference],["Rooms",spec.rooms||null],["Venue type",spec.venueType],["Parking",spec.parking?"Required":null]];
 const completeness=sharedEngine().completeness(selected);brief.innerHTML='<p><strong>Customer brief '+completeness.percent+'% complete</strong> · '+esc(completeness.missing.length?'Confirm: '+completeness.missing.join(', '):'All checklist items recorded')+'</p><div class="smv-match-facts">'+facts.map(([k,v])=>'<div><small>'+esc(k)+'</small><strong>'+esc(v||"Not recorded")+'</strong></div>').join("")+'</div>';
 const strict=$("#smvMatchStrict")?.checked!==false;
 results=rank(selected,venues).filter(x=>x.match.eligible&&(!strict||!spec.guests||x.match.capacityFit));
 const excluded=venues.length-results.length;
 count.textContent=fmt(results.length)+" eligible matches · "+fmt(excluded)+" excluded or not eligible · "+fmt(venues.length)+" venues reviewed";
 if(!results.length){out.innerHTML='<div class="smv-match-empty">No eligible venue match found. Review the customer requirements or add verified venue inventory. Do not relax a hard requirement without confirming it with the customer.</div>';return;}
 out.innerHTML=results.slice(0,30).map(({venue:v,match:m},i)=>'<article class="smv-match-card"><header><div><strong>'+esc(v.venue_name||"Unnamed venue")+'</strong><small>'+esc([v.venue_type,v.area,v.city].filter(Boolean).join(" · "))+'</small></div><div class="smv-match-score"><b>'+m.score+'%</b><small>assessed fit · '+m.confidence+'% venue evidence</small></div></header><div class="smv-match-tags"><span>Capacity '+(m.capacity?fmt(m.capacity):"not recorded")+'</span><span>Price '+(m.pricePerPerson?"₹"+fmt(m.pricePerPerson)+"/person":"not recorded")+'</span><span>'+esc(m.tier)+'</span><span>'+(m.distanceKm==null?"Distance unavailable":esc((m.distanceMode==="road"?"Road ":"Approx. straight-line ")+m.distanceKm.toFixed(1)+" km"))+'</span><span>Availability needs partner confirmation</span></div><div class="smv-match-explain"><b>Why this match</b><p>'+esc(m.reasons.filter(x=>!x.startsWith("Price not")&&!x.startsWith("Food preference not")).join(" · "))+'</p></div>'+(m.warnings.length?'<div class="smv-match-warning"><b>Verify before sharing</b><p>'+esc(m.warnings.join(" · "))+'</p></div>':"")+'<div class="smv-match-card-foot"><span>Rank #'+(i+1)+' · approved &amp; verified inventory</span><button type="button" data-open-lead="'+esc(selected.id)+'">Open customer enquiry →</button></div></article>').join("");
}
async function load(force){
 if(loading)return;const status=$("#smvMatchStatus"),db=window.getSupabaseClient?.();if(!db){if(status)status.textContent="CRM connection is not ready. Reload the workspace and retry.";return;}
 loading=true;if(status)status.textContent="Loading authorised enquiries and verified venue inventory…";
 try{
 sharedEngine();
 const [lr,eligibleVenues]=await Promise.all([
 db.from("customer_enquiries").select("id,location,occasion,guests,budget_per_person,food_preference,event_date,status,created_at,requirements,contact_remark,internal_notes,preferred_city,preferred_area,venue_type_preference,rooms_required,parking_required,outdoor_preferred,indoor_preferred,preferred_latitude,preferred_longitude").order("created_at",{ascending:false}).limit(3000),
 loadEligibleVenues(db)
 ]);
 if(lr.error)throw lr.error;
 leads=(lr.data||[]).filter(l=>!closed.has(norm(l.status)));venues=eligibleVenues;
 const select=$("#smvMatchLead"),prior=selected?.id;select.innerHTML='<option value="">Choose enquiry…</option>'+leads.map(l=>'<option value="'+esc(l.id)+'">'+esc([l.location,l.occasion,l.guests?l.guests+" guests":null,l.created_at?new Date(l.created_at).toLocaleDateString("en-IN"):null].filter(Boolean).join(" · "))+'</option>').join("");
 if(prior&&leads.some(l=>String(l.id)===String(prior)))select.value=String(prior);else if(leads.length===1)select.value=String(leads[0].id);
 selected=leads.find(l=>String(l.id)===select.value)||null;render();
 if(status)status.textContent="Refreshed "+new Date().toLocaleTimeString("en-IN")+" · "+fmt(leads.length)+" open enquiries · "+fmt(venues.length)+" approved + verified venues. Read-only matching.";
 }catch(e){console.error("SMV Smart Match Desk load failed",e);if(status)status.textContent="Matching data could not load: "+(e?.message||"connection or access issue")+". No CRM records were changed.";}
 finally{loading=false;}
}
function start(){mount();$("#crmLeadManagementBtn")?.addEventListener("click",()=>{const s=$("#smvSmartMatchDesk");if(s)s.hidden=true;});}
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",start);else start();
window.SMVSmartMatchDesk={open,refresh:()=>load(true),scoreVenue,rank,loadEligibleVenues};
})();