-- Applied to production as Supabase migration 20261228104832.
-- Requires the existing private smv_wa schema; no credentials included.
CREATE OR REPLACE FUNCTION smv_wa.read_status(p_job uuid, p_enquiry bigint)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
 actor uuid:=auth.uid(); r jsonb;
begin
 if actor is null or public.smv_is_active_staff() is not true then raise exception 'Admin access required' using errcode='42501'; end if;
 select jsonb_build_object('state',case when state in ('queued','processing') and created_at<now()-interval '3 minutes' then 'unknown' else state end,
   'at',created_at,'count',cardinality(venue_ids),'code',detail->>'code',
   'recipient_check',detail->>'recipient_check',
   'recipient_current',case when kind='assignment' then exists (select 1 from public.customer_enquiries c cross join smv_wa.settings cfg where c.id=jobs.enquiry_id and jobs.mobile_hash=sha256(convert_to(smv_wa.indian_mobile(c.mobile)||cfg.dispatch_guard,'utf8'))) else null end)
 into r from smv_wa.jobs where requested_by=actor and ((p_job is not null and id=p_job) or
  (p_job is null and enquiry_id=p_enquiry and kind='assignment')) order by created_at desc limit 1;
 return coalesce(r,'{}'::jsonb)||(select jsonb_build_object('enabled',enabled,'test_available',actor=test_admin and test_phone ~ '^91[6-9][0-9]{9}$','test_last4',case when actor=test_admin and test_phone ~ '^91[6-9][0-9]{9}$' then right(test_phone,4) else null end) from smv_wa.settings);
end $function$
;
