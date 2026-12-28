/* Internal vendor registration alerts. Only the existing administrator can opt in. */
(() => {
  const panel = document.getElementById('vendorAlerts');
  if (!panel) return;
  const toggle = panel.querySelector('[data-toggle]'), test = panel.querySelector('[data-test]');
  const status = panel.querySelector('[role=status]'), refresh = panel.querySelector('[data-refresh]');
  let current = null, busy = false;
  const update = async (action = 'status') => {
    if (busy) return;
    const client = window.getSupabaseClient?.();
    if (!client) return;
    if (action !== 'status') {
      if (!current) return;
      const message = action === 'disable' ? 'Turn off new vendor WhatsApp alerts?' :
        (action === 'test' ? 'Send a single test alert' : 'Send an alert for every new vendor registration lead') +
        ' to the saved admin WhatsApp number ending in ' + current.suffix +
        '? Confirm you control this number and agree to receive the alerts. Each message includes only a CRM reference and a secure link. WhatsApp charges may apply.';
      if (!window.confirm(message)) return;
    }
    busy = true;
    toggle.disabled = test.disabled = refresh.disabled = true;
    try {
      const {data,error} = await client.rpc('smv_vendor_alert_preference',{p_action:action,p_suffix:current?.suffix||null});
      if (error || !data || !/^\d{4}$/.test(data.suffix)) throw Error();
      current = data;
      panel.hidden = false;
      toggle.textContent = data.enabled ? 'Turn off alerts' : 'Enable alerts';
      const state = {accepted:'Accepted by Meta',processing:'Processing',queued:'Queued',blocked:'Blocked',skipped:'Skipped',failed:'Failed',unknown:'Delivery unconfirmed'};
      status.textContent = 'WhatsApp alerts ' + (data.enabled?'on':'off')+' · Admin •'+data.suffix +
        (data.last ? ' · Last '+(data.kind==='test'?'test':'lead')+' · '+(state[data.last]||'Check status') : '');
      if (action === 'test') window.setTimeout(()=>update(),6000);
    } catch {
      if (current) status.textContent = 'Could not confirm the alert status. Refresh before retrying.';
    } finally {
      busy = false;
      toggle.disabled = test.disabled = refresh.disabled = false;
    }
  };
  toggle.onclick = () => update(current?.enabled?'disable':'enable');
  test.onclick = () => update('test');
  refresh.onclick = () => update();
  window.addEventListener('crm:sync',event=>{
    if (event.detail?.state==='ready' && (!current || document.getElementById('smvIntake')?.value==='vendors')) update();
  });
})();
