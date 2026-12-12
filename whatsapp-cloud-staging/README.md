# SMV direct WhatsApp Cloud API — staged, not enabled

Business-only utility notifications, no paid intermediary. This branch contains payload preparation, a staged server-only transport adapter, and mock regression fixtures, NOT an activated integration. No live caller is wired, tests use mocked fetch only, and no secret is stored here.

## Template for approval
Name: smv_venue_assignment_v3
Category requested: UTILITY
Language: en_US
Body:
```
Hello!

Your enquiry has been shared with the selected venue(s).

View your assigned venues, photos and details here: {{1}}

Please expect a call from the venue(s).

Team Select My Venue
```
Sample parameter (illustrative): https://selectmyvenue.com/venue.html?id=00000000-0000-4000-8000-000000000001
Template category, wording, language and approval must be verified in Meta before production. Parameter is one line; multiple venues separated by spaced semicolons.

## Account setup prerequisites
- Meta developer app + WhatsApp product; verified business/account and billing as required.
- Confirm same-number coexistence eligibility for the existing business app. Do not unregister/migrate the active number without a separate approved migration plan.
- Phone Number ID, WABA ID, approved template, API version and server-side system user token with appropriate messaging access. Store secrets in Supabase Edge Function secrets only, never in GitHub, browser or chat.
- First use Meta test number and authorized test recipient. Do not send to live leads during testing.

## Remaining production work (must be completed before enabling)
1. Add staff-authorized, auditable consent record (enquiry, normalized recipient, consent source/time, opt-out) and collection path for new and existing enquiries. Existing phone number or Meta lead form submission alone is not presumed opt-in. No bulk backfill of consent.
2. Implement private durable transactional outbox, unique event keys per assignment batch, server-validated recipient/venue/consent, atomic claim and bounded spend controls. Handle reactivation, multiple venues, race conditions, closed/cancelled assignments and every assignment path; queue only after persisted success. No browser-supplied phone or free-form message. Do not blindly resend an ambiguous provider timeout.
3. Deploy authenticated staff-only server handler/worker with least privilege; verify Supabase RLS and service role isolation, disable by default. Server checks consent again before dispatch. Only new assignment events; no historical bulk sends. Keep free manual button available without bypassing consent.
4. Add verified Meta webhook signature and delivery status (accepted vs delivered vs failed); retries only when definitively safe, audit and manual review. Test live on owner-approved test number, confirm account-specific rates and caps, then enable explicitly. Do not charge or message real customers before approval.

The helper uses server-provided rows and consent evidence to assemble a template payload; it is not a substitute for authentication, database constraints, or outbox claims. Its event key is a candidate for durable idempotency, not an implemented uniqueness guarantee.

Run: node tests/whatsapp-cloud-preparation.cjs

## Staged transport
`submit-prepared.cjs` defaults to disabled and requires explicit configuration, valid fixed template, approved production mode or allowlisted test recipient, and a server-side token. It makes a single POST to the official Graph API only if all guards pass. Accepted is not delivered. Uncertain outcomes must be reconciled, never automatically retried. The caller still needs a durable claim, consent recheck and spend cap; this adapter does not implement those controls. No runtime deployment or scheduling is included. Both mock suites are included in `npm test`.

## Public profile links
Website repository sitemap.xml and venue.html confirm the existing /venue.html?id=UUID route. Pass authoritative public inventory IDs from the website's smv_public_venues result at dispatch time. Never derive public visibility from assignment status alone. Missing or unpublished profile blocks automatic send for manual review. No site changes required. The v3 template with URL-only inline profile links requires Meta approval and real-device clickability testing; one line per body parameter, multiple venues separated by spaced semicolons. If over the local ceiling, manual review rather than truncation. Do not submit dummy example ID as a working live link; choose a verified public profile for Meta's approval sample.

Sender display name: Select My Venue, subject to Meta approval for the registered production number. The underlying number remains part of WhatsApp identity and may be visible to recipients. Verify on an unsaved test contact before activation. No name/address repeated in the body. A single combined shortlist landing page is not implemented; each venue has its own existing public profile URL.
