// Compare Meta's echoed request number and WA ID without exposing either in logs.
// Different WhatsApp IDs can be legitimate; any discrepancy requires review, not a resend.
export function checkRecipientReceipt(data, expected) {
  if (!/^91[6-9][0-9]{9}$/.test(expected)) return "invalid_expected";
  const contacts = data?.contacts;
  if (!Array.isArray(contacts) || contacts.length !== 1) return "unavailable";
  const canonical = value => typeof value === "string" && /^\+?91[6-9][0-9]{9}$/.test(value) ? value.replace(/^\+/, "") : null;
  const input = canonical(contacts[0]?.input);
  const waId = canonical(contacts[0]?.wa_id);
  if (input && input !== expected) return "input_mismatch";
  if (!input) return "unavailable";
  if (!waId) return "id_unverified";
  return waId === expected ? "matched" : "id_mismatch";
}
export function classifyReceipt(response, expected) {
  const receipt = response.data?.messages?.[0];
  const receiptId = response.ok && typeof receipt?.id === "string" && receipt.id.startsWith("wamid.") ? receipt.id : null;
  const recipientCheck = receiptId ? checkRecipientReceipt(response.data, expected) : "unavailable";
  const state = receiptId ? (recipientCheck === "matched" ? "accepted" : "unknown") :
    (response.status >= 400 && response.status < 500 ? "failed" : "unknown");
  return {state, recipientCheck, receiptId, providerStatus:receiptId ? receipt.message_status ?? null : null};
}
