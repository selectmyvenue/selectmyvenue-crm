-- Private, single-recipient notifications. No public RPC or access to the delivery queue.
create table smv_wa.vendor_alert_config (
 singleton boolean primary key default true check(singleton),
 recipient text check (recipient ~ '^91[6-9][0-9]{9}$' and recipient <> '918368322256'),
 enabled boolean not null default false,
 consent_at timestamptz,
 constraint vendor_recipient_approved check(not enabled or (recipient is not null and consent_at is not null))
);
insert into smv_wa.vendor_alert_config(singleton) values(true);
create table smv_wa.vendor_alerts (
 id uuid primary key default gen_random_uuid(),
 kind text not null check(kind in ('probe','register','notify','connect','test')),
 enquiry_id bigint references public.customer_enquiries(id) on delete cascade,
 created_at timestamptz not null default now(),
 request_id bigint, nonce_hash bytea,
 state text not null default 'queued' check(state in ('queued','processing','ready','pending','blocked','failed','unknown','accepted','skipped')),
 finished_at timestamptz, detail jsonb not null default '{}'::jsonb, provider_id text,
 check((kind='notify')=(enquiry_id is not null)),
 unique(enquiry_id)
);
alter table smv_wa.vendor_alerts enable row level security;
alter table smv_wa.vendor_alert_config enable row level security;
revoke all on smv_wa.vendor_alert_config,smv_wa.vendor_alerts from public, anon, authenticated, service_role;
create function smv_wa.vendor_dispatch(p_job uuid) returns bigint
language plpgsql security invoker set search_path='' as $$
declare
 v_nonce text:=encode(extensions.gen_random_bytes(32),'hex');
 v_ticket bigint;
begin
 update smv_wa.vendor_alerts set nonce_hash=sha256(convert_to(v_nonce,'utf8'))
 where id=p_job and request_id is null and nonce_hash is null and state='queued';
 if not found then return null; end if;
 select net.http_post(
    url:='https://uajqwyoqbbswkfiwosyw.supabase.co/functions/v1/smv-vendor-alert',
    headers:=jsonb_build_object('Content-Type','application/json','x-smv-dispatch',(select dispatch_guard from smv_wa.settings where singleton)),
    body:=jsonb_build_object('id',p_job,'nonce',v_nonce),
    timeout_milliseconds:=55000)
 into v_ticket;
 update smv_wa.vendor_alerts set request_id=v_ticket where id=p_job;
 return v_ticket;
end $$;
revoke all on function smv_wa.vendor_dispatch(uuid) from public,anon,authenticated,service_role;
