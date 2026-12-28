-- The owner must opt in. The browser has no access to recipient configuration.
create function smv_wa.vendor_preferences(action text,expected_suffix text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  target text;
  cfg smv_wa.vendor_alert_config;
  latest smv_wa.vendor_alerts;
  ticket uuid;
begin
  if auth.uid() is null or not public.smv_is_active_staff() then
    raise exception 'Administrator access required' using errcode='42501';
  end if;
  select test_phone into target from smv_wa.settings where singleton and test_admin=auth.uid();
  if target is null or target !~ '^91[6-9][0-9]{9}$' or target='918368322256' then
    raise exception 'Separate admin WhatsApp number required' using errcode='42501';
  end if;
  select * into strict cfg from smv_wa.vendor_alert_config where singleton for update;
  if action in ('enable','test') then
    if right(target,4) is distinct from expected_suffix or
       (cfg.enabled and cfg.recipient is distinct from target) then
      raise exception 'Recipient changed. Refresh and verify the alert number.';
    end if;
    if not exists(select 1 from smv_wa.vendor_alerts where kind='probe' and state='ready'
           and detail->>'official'='true' and detail->>'approved'='true') then
      raise exception 'Approved vendor alert not available';
    end if;
    if action='test' and exists(select 1 from smv_wa.vendor_alerts where kind='test' and created_at>now()-interval '2 minutes') then
      raise exception 'Check the last test result before trying again';
    end if;
    update smv_wa.vendor_alert_config set recipient=target,enabled=(enabled or action='enable'),
      consent_at=case when enabled then consent_at else clock_timestamp() end where singleton returning * into cfg;
    if action='test' then
      insert into smv_wa.vendor_alerts(kind,created_at) values ('test',clock_timestamp()) returning id into ticket;
      perform smv_wa.vendor_dispatch(ticket);
    end if;
  elsif action='disable' then
    update smv_wa.vendor_alert_config set enabled=false,recipient=null,consent_at=null where singleton returning * into cfg;
  elsif action is distinct from 'status' then
    raise exception 'Unknown action';
  end if;
  select * into latest from smv_wa.vendor_alerts where kind in ('test','notify') order by created_at desc limit 1;
  return jsonb_build_object('enabled',cfg.enabled,'suffix',right(coalesce(cfg.recipient,target),4),
           'last',latest.state,'kind',latest.kind,'at',latest.created_at);
end $$;
revoke all on function smv_wa.vendor_preferences(text,text) from public,anon;
grant execute on function smv_wa.vendor_preferences(text,text) to authenticated;
create function public.smv_vendor_alert_preference(p_action text default 'status',p_suffix text default null)
returns jsonb language sql security invoker set search_path='' as $$
  select smv_wa.vendor_preferences(p_action,p_suffix);
$$;
revoke all on function public.smv_vendor_alert_preference(text,text) from public,anon;
grant execute on function public.smv_vendor_alert_preference(text,text) to authenticated;
notify pgrst,'reload schema';
