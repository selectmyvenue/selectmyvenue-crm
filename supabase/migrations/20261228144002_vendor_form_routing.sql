-- Only validated webhook submissions receive the durable category.
alter table public.customer_enquiries add column vendor_meta_id text
    check(vendor_meta_id ~ '^[0-9]{6,25}$');
create unique index customer_enquiries_vendor_meta_uniq on public.customer_enquiries(vendor_meta_id)
    where vendor_meta_id is not null;

create function smv_wa.guard_vendor_form() returns trigger
language plpgsql security invoker set search_path='' as $$
begin
 if tg_op='UPDATE' and old.vendor_meta_id is not distinct from new.vendor_meta_id then return new; end if;
 if (tg_op='UPDATE' or new.vendor_meta_id is not null) and current_user not in ('service_role','postgres') then
   raise exception 'Vendor intake is managed by the signed form integration' using errcode='42501';
 end if;
 return new;
end $$;
create trigger smv_guard_vendor_form before insert or update of vendor_meta_id on public.customer_enquiries
for each row execute function smv_wa.guard_vendor_form();

-- Do not turn an application from a vendor into a customer's venue referral.
create function smv_wa.guard_vendor_referral() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if exists(select 1 from public.customer_enquiries where id=new.enquiry_id and vendor_meta_id is not null) then
   raise exception 'Vendor registration leads cannot be assigned to venues' using errcode='23514';
 end if;
 return new;
end $$;
create trigger smv_guard_vendor_referral before insert or update of enquiry_id on public.venue_enquiry_assignments
for each row execute function smv_wa.guard_vendor_referral();

create function smv_wa.queue_vendor_alert() returns trigger
language plpgsql security definer set search_path='' as $$
declare job uuid;
begin
 insert into smv_wa.vendor_alerts(kind,enquiry_id,state,detail)
 select 'notify',new.id,case when enabled then 'queued' else 'skipped' end,
        case when enabled then '{}'::jsonb else '{"reason":"alerts_disabled"}'::jsonb end
 from smv_wa.vendor_alert_config where singleton
 on conflict (enquiry_id) do nothing returning id into job;
 if job is not null and exists(select 1 from smv_wa.vendor_alerts where id=job and state='queued') then
   begin
    perform smv_wa.vendor_dispatch(job);
   exception when others then
    update smv_wa.vendor_alerts set state='failed',detail='{"reason":"dispatch_failed"}'::jsonb where id=job;
   end;
 end if;
 return new;
end $$;
create trigger smv_new_vendor_alert after insert on public.customer_enquiries
for each row when (new.vendor_meta_id is not null) execute function smv_wa.queue_vendor_alert();
revoke all on function smv_wa.guard_vendor_form(), smv_wa.guard_vendor_referral(),smv_wa.queue_vendor_alert() from public,anon,authenticated,service_role;
notify pgrst,'reload schema';
