'use strict';
(() => {
  const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const money=n=>n>0?'₹'+Number(n).toLocaleString('en-IN',{maximumFractionDigits:0}):'Check price';
  window.SMVReview=(lead,venues,onApprove)=>{
    if(!lead||!venues.length)return;
    const engine=window.SMVMatchingEngine, dialog=document.createElement('dialog');
    const spec=engine.requirements(lead),budget=spec.budget||(spec.guests?spec.totalBudget/spec.guests:0);
    const columns=venues.map(v=>{
      const m=engine.score(lead,v),price=Number(v.price_min_per_person), food=[v.food_veg?'Veg':'',v.food_non_veg?'Non-veg':''].filter(Boolean);
      return [v.venue_name, [v.area,v.city].filter(Boolean).join(', '), m.score+'% · '+engine.tier(m),
        m.dataConfidence+'% of weighted criteria known', m.distanceKm==null?'Check distance':m.distanceKm.toFixed(1)+' km · '+m.distanceMode,
        (v.capacity_min||'—')+' to '+(v.capacity_max||'—')+' guests',food.join(' + ')||'Check menu',
        v.rooms_available===false?'No rooms':v.room_count??'Check rooms',
        money(price), spec.guests>0&&price>0?money(price*spec.guests):'Check guests & price',
        budget&&price?price<=budget?'Within starting budget':money(price-budget)+' above / guest':'Check budget',
        m.reasons.join(' · ')||'No confirmed fit', m.warnings.join(' · ')||'Verify final quote and date'];
    });
    const labels=['Venue','Location','Match score','Data coverage','Distance','Capacity','Food','Rooms','From / guest','Estimated minimum','Budget check','Matches','Review'];
    dialog.className='smv-desk smv-review';
    dialog.setAttribute('aria-label','Compare selected venues');
    dialog.innerHTML='<div class="desk-head"><div><small>SELECTION REVIEW</small><h2>'+venues.length+' selected · '+esc(lead.customer_name||'#'+lead.id)+'</h2></div><button type="button" class="desk-close">Close</button></div>'+
       '<p>'+esc([lead.event_date,spec.guests?spec.guests+' guests':'Guest count missing',budget?money(budget)+' budget / guest':'Check budget'].filter(Boolean).join(' · '))+'</p>'+
       '<div class="desk-scroll" tabindex="0"><table><tbody>'+labels.map((label,i)=>'<tr><th scope="row">'+label+'</th>'+columns.map(col=>i===0?'<th scope="col">'+esc(col[i])+'</th>':'<td>'+esc(col[i]||'—')+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>'+
       '<div class="desk-bottom"><span>Estimates use starting price × guests. Confirm availability, inclusions and final quote with each venue.</span>'+
       (onApprove?'<button class="desk-approve" type="button">Assign '+venues.length+' to partners</button>':'')+'</div>';
    document.body.append(dialog);
    dialog.querySelector('.desk-close').onclick=()=>dialog.close();
    if(onApprove)dialog.querySelector('.desk-approve').onclick=e=>{e.currentTarget.disabled=true;dialog.close();onApprove();};
    dialog.addEventListener('close',()=>dialog.remove(),{once:true});
    dialog.showModal();
  };
})();
