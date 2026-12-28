'use strict';
(() => {
  const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const money=n=>n>0?'₹'+Number(n).toLocaleString('en-IN',{maximumFractionDigits:0}):'Check price';
  window.SMVReview=(lead,venues,onApprove,options={})=>{
    if(!lead||!venues.length)return;
    const engine=window.SMVMatchingEngine, dialog=document.createElement('dialog');
    const spec=engine.requirements(lead),budget=spec.budget||(spec.guests?spec.totalBudget/spec.guests:0);
    const columns=venues.map(v=>{
      const m=engine.score(lead,v),price=Number(m.packagePrice||v.price_min_per_person), food=[v.food_veg?'Veg':'',v.food_non_veg?'Non-veg':''].filter(Boolean);
      return [v.venue_name, [v.area,v.city].filter(Boolean).join(', '), m.score+'% · '+engine.tier(m),
        m.dataConfidence+'% of weighted criteria known', m.distanceKm==null?'Check distance':m.distanceKm.toFixed(1)+' km · '+(m.distanceMode==='road'?'road':'straight-line estimate'),
        (v.capacity_min||'—')+' to '+(m.effectiveCapacity||v.capacity_max||'—')+' guests', m.matchedSpace?.name||m.matchedSpace?.kind||'Confirm event space',food.join(' + ')||'Check menu',
        v.rooms_available===false?'No rooms':v.room_count??'Check rooms',
        (m.packagePrice?'Meal package · ':'')+money(price), spec.guests>0&&price>0?money(price*spec.guests):'Check guests & price',
        budget&&price?price<=budget?'Within starting budget':money(price-budget)+' above / guest':'Check budget',
        m.reasons.join(' · ')||'No confirmed fit', m.warnings.join(' · ')||'Verify final quote and date'];
    });
    const labels=['Venue','Location','Match score','Data coverage','Distance','Capacity','Event space','Food','Rooms','From / guest','Estimated minimum','Budget check','Matches','Review'];
    dialog.className='smv-desk smv-review';
    dialog.setAttribute('aria-label','Compare selected venues');
    dialog.innerHTML='<div class="desk-head"><div><small>SELECTION REVIEW</small><h2>'+venues.length+' selected · '+esc(lead.customer_name||'#'+lead.id)+'</h2></div><button type="button" class="desk-close">Close</button></div>'+
       '<p>'+esc([lead.event_date,spec.guests?spec.guests+' guests':'Guest count missing',budget?money(budget)+' budget / guest':'Check budget'].filter(Boolean).join(' · '))+'</p>'+
       '<div class="desk-scroll" tabindex="0"><table><tbody>'+labels.map((label,i)=>'<tr><th scope="row">'+label+'</th>'+columns.map(col=>i===0?'<th scope="col">'+esc(col[i])+'</th>':'<td>'+esc(col[i]||'—')+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>'+
       '<div class="desk-bottom"><span>Estimates use starting price × guests. Confirm availability, inclusions and final quote with each venue.</span>'+
       (onApprove?'<div class="desk-confirm">'+(options.whatsapp?'<label class="desk-consent"><input type="checkbox" data-wa-consent> Customer •'+esc(options.mobileLast)+' number verified and agreed to a customer WhatsApp draft (optional)</label>':'')+'<button class="desk-approve" type="button">Assign '+venues.length+' to partners</button>'+(options.whatsapp?'<button class="desk-approve-wa" type="button" disabled>Assign + Customer WhatsApp draft</button>':'')+'</div>':'')+'</div>';
    document.body.append(dialog);
    dialog.querySelector('.desk-close').onclick=()=>dialog.close();
    if(onApprove){
      const consent=dialog.querySelector('[data-wa-consent]'),wa=dialog.querySelector('.desk-approve-wa');
      const submit=whatsapp=>{if(whatsapp&&!consent?.checked)return;dialog.querySelectorAll('button').forEach(b=>b.disabled=true);dialog.close();onApprove({whatsapp});};
      dialog.querySelector('.desk-approve').onclick=()=>submit(false);
      if(wa){wa.onclick=()=>submit(true);consent.onchange=()=>wa.disabled=!consent.checked;}
    }
    dialog.addEventListener('close',()=>dialog.remove(),{once:true});
    dialog.showModal();
  };
})();
