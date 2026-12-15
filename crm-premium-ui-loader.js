(function(){
  const PREMIUM_HREF='crm-premium-ui-20260923.css?v=20261002-master-v12';
  const MOBILE_QUERY='(max-width:760px)';
  const FINAL_LAYOUT_STYLE_ID='smvLead13ColumnFinalLayout';
  let premiumLink=null;

  function ensureFinalLeadLayout(){
    if(!document.head)return;
    let style=document.getElementById(FINAL_LAYOUT_STYLE_ID);
    if(!style){
      style=document.createElement('style');
      style.id=FINAL_LAYOUT_STYLE_ID;
      style.textContent=`
@media (min-width:1100px){
  body .crm-app .table-wrapper{
    width:100%!important;
    max-width:100%!important;
    overflow-x:hidden!important;
  }
  body .crm-app .leads-table{
    width:100%!important;
    max-width:100%!important;
    min-width:0!important;
    table-layout:fixed!important;
  }

  /* Final header containment: keep the full right control set visible. */
  body .crm-app .crm-header{
    grid-template-columns:minmax(400px,420px) minmax(520px,1fr) minmax(390px,450px)!important;
    gap:8px!important;
    padding:0 8px!important;
    overflow:hidden!important;
  }
  body .crm-app .crm-header-actions{
    width:100%!important;
    max-width:450px!important;
    min-width:0!important;
    display:flex!important;
    align-items:center!important;
    justify-content:flex-end!important;
    gap:4px!important;
    overflow:visible!important;
  }
  body .crm-app .crm-header-actions .staff-name{
    width:140px!important;
    max-width:140px!important;
    min-width:0!important;
    flex:0 1 140px!important;
    overflow:hidden!important;
    text-overflow:ellipsis!important;
    white-space:nowrap!important;
  }
  body .crm-app .crm-header-actions .account-password-btn{
    width:115px!important;
    max-width:115px!important;
    min-width:0!important;
    flex:0 1 115px!important;
    overflow:hidden!important;
    text-overflow:ellipsis!important;
    white-space:nowrap!important;
  }
  body .crm-app .crm-header-actions .logout-btn{
    display:inline-flex!important;
    width:70px!important;
    max-width:70px!important;
    min-width:70px!important;
    flex:0 0 70px!important;
    min-height:32px!important;
    height:32px!important;
    overflow:visible!important;
    white-space:nowrap!important;
  }
  body .crm-app .leads-table th,
  body .crm-app .leads-table td{
    display:table-cell!important;
    box-sizing:border-box!important;
    padding-left:6px!important;
    padding-right:6px!important;
    position:static!important;
    inset:auto!important;
    left:auto!important;
    right:auto!important;
    z-index:auto!important;
    box-shadow:none!important;
    vertical-align:middle!important;
  }

  /* Current Master CRM has 15 fields. Their final widths are defined below. */
  body .crm-app .leads-table th{
    font-size:9.6px!important;
    letter-spacing:.035em!important;
  }
  body .crm-app .leads-table td{
    font-size:11.4px!important;
    line-height:1.24!important;
  }

  /* Comment remains compact: blank = one subtle +, saved = Y + view + edit. */
  body .crm-app .leads-table .comment-add-btn{
    width:27px!important;
    min-width:27px!important;
    max-width:27px!important;
    height:27px!important;
    min-height:27px!important;
    max-height:27px!important;
    padding:0!important;
    border:0!important;
    background:transparent!important;
    color:#91a09c!important;
    font-size:18px!important;
    font-weight:500!important;
    line-height:1!important;
    box-shadow:none!important;
  }
  body .crm-app .leads-table .comment-add-btn:hover{
    color:#08745d!important;
    background:#eef8f5!important;
  }

  body .crm-app .leads-table .venue-assignment-count{
    min-width:20px!important;
    height:20px!important;
    padding:0 5px!important;
    font-size:9px!important;
  }
}

/* Final 15-column contract: isolated from legacy CRM/venue/employee layouts. */
@media (min-width:761px){
  #smvMasterEnquiriesTable{width:100%!important;min-width:0!important;max-width:100%!important;table-layout:fixed!important}
  #smvMasterEnquiriesTable thead th,#smvMasterEnquiriesTable tbody td{
    display:table-cell!important;box-sizing:border-box!important;min-width:0!important;
    padding:8px 5px!important;vertical-align:middle!important;overflow:hidden!important;
    white-space:normal!important;overflow-wrap:anywhere!important;word-break:normal!important;
    text-overflow:clip!important;line-height:1.3!important;
  }
  #smvMasterEnquiriesTable thead th:nth-child(1),#smvMasterEnquiriesTable tbody td:nth-child(1):not([colspan]){width:8%!important;min-width:0!important;max-width:none!important}
  #smvMasterEnquiriesTable thead th:nth-child(2),#smvMasterEnquiriesTable tbody td:nth-child(2):not([colspan]){width:8.5%!important;min-width:0!important;max-width:none!important}
  #smvMasterEnquiriesTable thead th:nth-child(3),#smvMasterEnquiriesTable tbody td:nth-child(3):not([colspan]){width:9%!important;min-width:0!important;max-width:none!important}
  #smvMasterEnquiriesTable thead th:nth-child(4),#smvMasterEnquiriesTable tbody td:nth-child(4):not([colspan]){width:7%!important;min-width:0!important;max-width:none!important}
  #smvMasterEnquiriesTable thead th:nth-child(5),#smvMasterEnquiriesTable tbody td:nth-child(5):not([colspan]){width:5.5%!important;min-width:0!important;max-width:none!important}
  #smvMasterEnquiriesTable thead th:nth-child(6),#smvMasterEnquiriesTable tbody td:nth-child(6):not([colspan]){width:6%!important;min-width:0!important;max-width:none!important}
  #smvMasterEnquiriesTable thead th:nth-child(7),#smvMasterEnquiriesTable tbody td:nth-child(7):not([colspan]){width:6.5%!important;min-width:0!important;max-width:none!important}
  #smvMasterEnquiriesTable thead th:nth-child(8),#smvMasterEnquiriesTable tbody td:nth-child(8):not([colspan]){width:3.5%!important;min-width:0!important;max-width:none!important}
  #smvMasterEnquiriesTable thead th:nth-child(9),#smvMasterEnquiriesTable tbody td:nth-child(9):not([colspan]){width:5%!important;min-width:0!important;max-width:none!important}
  #smvMasterEnquiriesTable thead th:nth-child(10),#smvMasterEnquiriesTable tbody td:nth-child(10):not([colspan]){width:10%!important;min-width:0!important;max-width:none!important}
  #smvMasterEnquiriesTable thead th:nth-child(11),#smvMasterEnquiriesTable tbody td:nth-child(11):not([colspan]){width:6%!important;min-width:0!important;max-width:none!important}
  #smvMasterEnquiriesTable thead th:nth-child(12),#smvMasterEnquiriesTable tbody td:nth-child(12):not([colspan]){width:7%!important;min-width:0!important;max-width:none!important}
  #smvMasterEnquiriesTable thead th:nth-child(13),#smvMasterEnquiriesTable tbody td:nth-child(13):not([colspan]){width:5.5%!important;min-width:0!important;max-width:none!important}
  #smvMasterEnquiriesTable thead th:nth-child(14),#smvMasterEnquiriesTable tbody td:nth-child(14):not([colspan]){width:5.5%!important;min-width:0!important;max-width:none!important}
  #smvMasterEnquiriesTable thead th:nth-child(15),#smvMasterEnquiriesTable tbody td:nth-child(15):not([colspan]){width:7%!important;min-width:0!important;max-width:none!important}
  #smvMasterEnquiriesTable thead th{font-size:10px!important;letter-spacing:.025em!important;text-align:center!important}
  #smvMasterEnquiriesTable tbody td{font-size:11.5px!important}
  #smvMasterEnquiriesTable tbody td:nth-child(-n+7){text-align:left!important}
  #smvMasterEnquiriesTable tbody td:nth-child(n+8){text-align:center!important}
  #smvMasterEnquiriesTable .crm-inline-field,#smvMasterEnquiriesTable .inline-display,#smvMasterEnquiriesTable .crm-inline-editor,
  #smvMasterEnquiriesTable .customer-cell strong,#smvMasterEnquiriesTable .smv-compact-source{
    display:block!important;width:100%!important;max-width:100%!important;min-width:0!important;
    box-sizing:border-box!important;white-space:normal!important;overflow-wrap:anywhere!important;word-break:normal!important;
    text-overflow:clip!important;overflow:hidden!important;line-height:1.3!important;
  }
  #smvMasterEnquiriesTable .crm-inline-field.editing,#smvMasterEnquiriesTable .crm-inline-field.editing .crm-inline-editor{
    width:100%!important;min-width:0!important;max-width:100%!important;box-sizing:border-box!important;
  }
  #smvMasterEnquiriesTable .lead-food-cell .crm-inline-field,
  #smvMasterEnquiriesTable .lead-food-cell .inline-display{
    display:block!important;position:static!important;inset:auto!important;transform:none!important;
    height:auto!important;min-height:0!important;max-height:none!important;
    width:100%!important;min-width:0!important;max-width:100%!important;
    padding:0!important;margin:0!important;border:0!important;
    white-space:normal!important;overflow-wrap:anywhere!important;word-break:normal!important;
    text-overflow:clip!important;overflow:visible!important;-webkit-line-clamp:unset!important;
    font-weight:600!important;line-height:1.35!important;
  }
  #smvMasterEnquiriesTable .lead-food-cell{height:auto!important;max-height:none!important;white-space:normal!important;overflow-wrap:anywhere!important}
  #smvMasterEnquiriesTable .lead-food-cell .crm-inline-field.editing{padding:0!important}
  #smvMasterEnquiriesTable .lead-food-cell .crm-inline-editor{height:auto!important;min-height:30px!important;max-height:none!important;min-width:0!important}
  #smvMasterEnquiriesTable .crm-status-badge,#smvMasterEnquiriesTable .status-badge{
    display:inline-flex!important;max-width:100%!important;min-width:0!important;box-sizing:border-box!important;
    white-space:normal!important;overflow-wrap:anywhere!important;word-break:normal!important;line-height:1.2!important;
    padding:5px 6px!important;font-size:10.5px!important;text-align:center!important;height:auto!important;
  }
  #smvMasterEnquiriesTable .crm-comment-cell{display:flex!important;align-items:center!important;justify-content:center!important;gap:2px!important;flex-wrap:wrap!important;max-width:100%!important;min-width:0!important}
  #smvMasterEnquiriesTable .crm-comment-cell .comment-icon-btn,#smvMasterEnquiriesTable .comment-add-btn{width:20px!important;min-width:0!important;max-width:20px!important;flex:0 0 20px!important;height:24px!important;padding:0!important;margin:0!important}
  #smvMasterEnquiriesTable td.action-column{padding:6px 4px!important;overflow:hidden!important}
  #smvMasterEnquiriesTable .view-lead-btn,#smvMasterEnquiriesTable .venue-assign-btn{
    display:inline-flex!important;width:100%!important;max-width:100%!important;min-width:0!important;box-sizing:border-box!important;
    align-items:center!important;justify-content:center!important;flex-wrap:wrap!important;gap:3px!important;
    min-height:32px!important;height:auto!important;padding:6px 3px!important;margin:0!important;
    white-space:normal!important;overflow-wrap:normal!important;line-height:1.15!important;font-size:11px!important;
  }
  #smvMasterEnquiriesTable td.assign-action-cell .venue-assign-btn{
    position:static!important;inset:auto!important;transform:none!important;
    flex-wrap:nowrap!important;white-space:nowrap!important;gap:2px!important;
    padding:5px 2px!important;margin:0!important;min-width:0!important;max-width:100%!important;
    height:auto!important;max-height:none!important;box-sizing:border-box!important;
  }
  #smvMasterEnquiriesTable td.assign-action-cell .assign-icon{display:none!important}
  #smvMasterEnquiriesTable td.assign-action-cell .venue-assign-btn span{flex:0 1 auto!important;min-width:0!important;white-space:nowrap!important}
  #smvMasterEnquiriesTable .venue-assignment-count{min-width:16px!important;height:16px!important;padding:0 3px!important;font-size:9px!important;flex:0 0 auto!important}
}
@media (min-width:1100px) and (max-width:1450px){
  #smvMasterEnquiriesTable thead th,#smvMasterEnquiriesTable tbody td{padding-left:3px!important;padding-right:3px!important}
  #smvMasterEnquiriesTable tbody td{font-size:10.5px!important}
  #smvMasterEnquiriesTable .crm-status-badge,#smvMasterEnquiriesTable .status-badge{font-size:10px!important;padding:4px!important}
  #smvMasterEnquiriesTable .view-lead-btn,#smvMasterEnquiriesTable .venue-assign-btn{font-size:10px!important}
}
@media (min-width:761px) and (max-width:1099px){
  #smvMasterEnquiriesScroll{overflow-x:auto!important;max-width:100%!important}
  #smvMasterEnquiriesTable{width:1200px!important;min-width:1200px!important;max-width:none!important}
}

`;
      document.head.appendChild(style);
    }else if(document.head.lastElementChild!==style){
      document.head.appendChild(style);
    }
  }

  function getMobileLink(){
    return [...document.head.querySelectorAll('link[rel="stylesheet"]')]
      .find(link => /crm-mobile-20260923\.css/i.test(link.getAttribute('href') || '')) || null;
  }

  function ensureOrder(){
    if(!document.head)return;

    if(!premiumLink){
      premiumLink=document.getElementById('smvPremiumUiRuntime');
      if(!premiumLink){
        premiumLink=document.createElement('link');
        premiumLink.rel='stylesheet';
        premiumLink.id='smvPremiumUiRuntime';
        premiumLink.href=PREMIUM_HREF;
        document.head.appendChild(premiumLink);
      }
    }

    const isPhone=window.matchMedia(MOBILE_QUERY).matches;
    const mobileLink=getMobileLink();

    // The column overrides belong last. Treat the preceding stylesheet as
    // the tail so our own observer does not keep moving and reloading CSS.
    const last=document.head.lastElementChild;
    const tail=last?.id===FINAL_LAYOUT_STYLE_ID?last.previousElementSibling:last;
    if(isPhone && mobileLink){
      if(premiumLink.nextElementSibling!==mobileLink || tail!==mobileLink){
        document.head.appendChild(premiumLink);
        document.head.appendChild(mobileLink);
      }
    }else{
      if(tail!==premiumLink){
        document.head.appendChild(premiumLink);
      }
    }

    /* Desktop layout override must stay after premium CSS, because premium CSS is re-appended at runtime. */
    ensureFinalLeadLayout();


  }

  function boot(){
    ensureOrder();
    [150,400,900,1800].forEach(ms=>setTimeout(ensureOrder,ms));

    const observer=new MutationObserver(()=>setTimeout(ensureOrder,0));
    observer.observe(document.head,{childList:true});
    setTimeout(()=>observer.disconnect(),12000);

    const mq=window.matchMedia(MOBILE_QUERY);
    const sync=()=>setTimeout(ensureOrder,0);
    if(mq.addEventListener)mq.addEventListener('change',sync);
    else mq.addListener(sync);
  }

  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',boot,{once:true});
  else boot();
})();