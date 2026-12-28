// Customer notifications are independent of the existing partner WhatsApp draft.
// No recipient, provider token or message text may be supplied to the test endpoint.
(() => {
  "use strict";
  const get = id => document.getElementById(id);
  const panel = get("smvCustomerWA");
  if (!panel) return;
  const consent = get("smvWAConsent");
  const label = get("smvWALabel");
  const test = get("smvWATest");
  const status = get("smvWAResult");
  const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
  let active = null;
  const stateLabel = data => ({
    queued: "Queued", processing: "Submitting to Meta", accepted: data?.recipient_check === "matched" ? "Meta accepted · recipient matched; delivery not confirmed" : "Meta accepted · delivery not confirmed",
    failed: "Failed" + (data.code ? " (" + data.code + ")" : ""),
    skipped: "Skipped after verification", unknown: ["input_mismatch","id_mismatch","id_unverified","unavailable"].includes(data?.recipient_check) ? "Recipient receipt needs review · do not resend" : "Status unknown · check before resending"
  }[data?.state] || "Status unavailable");
  const notify = (message, type) => {
    if (typeof showToast === "function") showToast(message, type);
  };
  function phoneFor(lead) {
    const raw = String(lead?.mobile || "").trim();
    const digits = raw.replace(/\D/g, "");
    return /^[+0-9()\s.-]+$/.test(raw) && /^(91|0)?[6-9]\d{9}$/.test(digits) ? "91" + digits.slice(-10) : "";
  }
  function eligible(lead) {
    const state = String(lead?.status || "").trim().toLowerCase();
    const outcome = String(lead?.call_outcome || "").trim().toLowerCase();
    return !!state && !["lost","closed","not-interested","booked","converted"].includes(state) && outcome !== "wrong number";
  }
  function formatPhone(phone) { return "+" + phone.slice(0,2) + " " + phone.slice(2,7) + " " + phone.slice(7); }
  function setStatus(text, warning = false) {
    status.textContent = text;
    status.dataset.warning = String(warning);
  }
  async function track(ctx, job, testCount = 0) {
    const prefix = testCount ? `Owner test •${ctx.testLast4} · ${testCount} ${testCount === 1 ? "link" : "links"}` : "Customer •" + ctx.mobile.slice(-4);
    const serial = ++ctx.serial;
    const paint = (line, warning) => {
      if (active === ctx && serial === ctx.serial) setStatus(line, warning);
    };
    paint(prefix + " · Queued");
    for (const delay of [900, 1500, 2500, 4000, 6500, 9500]) {
      await sleep(delay);
      try {
        const {data, error} = await ctx.db.rpc("smv_customer_wa_status", {p_job: job, p_enquiry: null});
        if (error || !data?.state || ["queued","processing"].includes(data.state)) continue;
        const line = prefix + " · " + stateLabel(data);
        const warning = data.state !== "accepted";
        paint(line, warning);
        notify(line, warning ? "warning" : "success");
        return;
      } catch (_) { /* Status checks never repeat the send. */ }
    }
    const line = prefix + " · Status pending. Check before resending.";
    paint(line, true);
    notify(line, "warning");
  }
  async function open(lead, db) {
    const ctx = active = {db, lead: String(lead.id), mobile: phoneFor(lead), serial: 0, testLast4: ""};
    panel.hidden = false;
    consent.checked = false;
    consent.disabled = true;
    test.hidden = true;
    test.disabled = true;
    label.textContent = "Customer WhatsApp";
    setStatus("Checking availability…");
    try {
      const {data, error} = await db.rpc("smv_customer_wa_status", {p_enquiry: lead.id, p_job: null});
      if (ctx !== active) return;
      if (error || !data) throw new Error();
      if (data.enabled !== true) return setStatus("Automatic messages are off.");
      ctx.testLast4 = data.test_available && /^\d{4}$/.test(data.test_last4 || "") ? data.test_last4 : "";
      test.hidden = !ctx.testLast4;
      test.disabled = !ctx.testLast4;
      test.textContent = ctx.testLast4 ? "Owner test •" + ctx.testLast4 : "Owner test";
      const allowed = ctx.mobile && eligible(lead);
      consent.disabled = !allowed;
      label.textContent = allowed ? "Customer number verified & agreed to auto WhatsApp •" + ctx.mobile.slice(-4) : "Customer auto WhatsApp unavailable";
      let info = allowed ? "Customer confirmation goes only to this enquiry's verified number. Partner WhatsApp is separate." : "Check the customer number and enquiry status.";
      if (data.state) {
        const when = new Date(data.at).toLocaleString("en-IN", {day:"numeric",month:"short",hour:"2-digit",minute:"2-digit", timeZone:"Asia/Kolkata"});
        info = data.recipient_current === false ? "Previous message used a different or unavailable number · " + when + " · verify before sending again" : "Last customer message · " + stateLabel(data) + " · " + when;
      }
      setStatus(info, !allowed || data.recipient_current === false || ["unknown","failed","skipped"].includes(data.state));
    } catch (_) {
      if (ctx === active) setStatus("WhatsApp unavailable. Assignment still works.", true);
    }
  }
  function capture(lead, selected) {
    if (!consent.checked) return null;
    const ctx = active;
    if (consent.disabled || !ctx?.mobile || !eligible(lead) || ctx.lead !== String(lead.id) || ctx.mobile !== phoneFor(lead)) {
      throw new Error("Reopen this enquiry and confirm the customer number.");
    }
    if (selected.length > 9) throw new Error("Select up to 9 venues per WhatsApp message.");
    const ids = window.smvGetAssignmentSelection?.();
    if (ids?.length && (ids.length !== selected.length || ids.some(id => !selected.includes(String(id))))) {
      throw new Error("Open All Venues and clear the search to review all selected venues before sending.");
    }
    if (!window.confirm("Send the customer confirmation only to " + formatPhone(ctx.mobile) + "?\n\nConfirm you have verified the complete WhatsApp number with this customer and obtained consent. Do not proceed for an unknown, incorrect or shared number unless the customer has authorized it. This is separate from partner WhatsApp.")) {
      consent.checked = false;
      throw new Error("Customer WhatsApp cancelled. Review the number, or assign without customer WhatsApp.");
    }
    return ctx;
  }
  async function save(ctx, selected, note) {
    if (active !== ctx || !consent.checked || consent.disabled) throw new Error("Customer or consent changed. Reopen the enquiry before sending.");
    const {data, error} = await ctx.db.rpc("smv_assign_with_customer_wa", {
      p_enquiry: ctx.lead, p_venues: selected, p_note: note, p_mobile: ctx.mobile, p_consent: true
    });
    if (error) throw error;
    if (!Array.isArray(data?.created) || !Array.isArray(data?.reactivated)) throw new Error("Check assignment status before retrying.");
    if (active === ctx) consent.checked = false;
    if (data.job_id) void track(ctx, data.job_id);
    else if (active === ctx) setStatus("No new profile links to send.");
    return data;
  }
  test.addEventListener("click", async () => {
    const ctx = active;
    if (!ctx || !ctx.testLast4 || test.disabled || test.hidden) return;
    const ids = [...new Set(window.smvGetAssignmentSelection?.() ||
      Array.from(document.querySelectorAll("#venueAssignmentList .venue-assignment-checkbox:checked:not(:disabled)"), el => el.value))];
    if (!ids.length || ids.length > 9) return setStatus("Select 1 to 9 venues for one WhatsApp test.", true);
    const count = ids.length;
    const links = count === 1 ? "1 venue link" : count + " venue links";
    if (!window.confirm(`Send one WhatsApp test with ${links} to your configured owner number ending ${ctx.testLast4}?\n\nNo assignment will be saved. Only you will receive this message. Standard messaging charges may apply.`)) return;
    setStatus("Preparing test · " + links);
    test.disabled = true;
    try {
      const {data, error} = await ctx.db.rpc("smv_test_customer_wa_batch", {p_venues: ids});
      if (error || !data) throw error || new Error("Check your WhatsApp before retrying.");
      await track(ctx, data, count);
    } catch (e) {
      if (ctx === active) setStatus(e?.message || "Test status unavailable. Check before retrying.", true);
    } finally {
      if (ctx === active) test.disabled = false;
    }
  });
  window.smvCustomerWA = {open, capture, save, close() {active = null; consent.checked = false; consent.disabled = true; test.disabled = true; test.hidden = true; panel.hidden = true;}};
})();
