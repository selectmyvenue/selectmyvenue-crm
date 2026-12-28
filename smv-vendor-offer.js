/* Generic, voluntary vendor discovery cross-sell. Never reads customer records. */
(function () {
  'use strict';
  const message = 'Namaste! Along with finding your venue, Select My Venue can also help you explore event vendors, including photography, decor, bridal makeup, catering, DJs and more. Browse services and request a quote only if you need one: https://selectmyvenue.com/vendors.html?utm_source=smv_crm&utm_medium=referral&utm_campaign=vendor_discovery';
  document.addEventListener('click', async function (event) {
    const button = event.target.closest && event.target.closest('[data-smv-vendor-offer-copy]');
    if (!button) return;
    const panel = button.closest('[data-smv-vendor-offer]');
    const field = panel.querySelector('[data-smv-vendor-offer-text]');
    const status = panel.querySelector('[data-smv-vendor-offer-status]');
    try {
      if (!navigator.clipboard || !navigator.clipboard.writeText) throw new Error('Clipboard unavailable');
      await navigator.clipboard.writeText(message);
      field.hidden = true;
      status.textContent = 'Copied. Review and share only if the customer wants vendor information.';
    } catch (error) {
      field.value = message;
      field.hidden = false;
      field.focus();
      field.select();
      status.textContent = 'Copy the selected message. Share only with interested customers.';
    }
  });
}());
