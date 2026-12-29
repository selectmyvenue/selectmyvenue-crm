begin;
-- Run in a transaction with rollback. All applications and receipts are synthetic.
do $verify$
declare
 actor_id uuid; v uuid; rev integer; paid_ref text:='QA'||upper(replace(gen_random_uuid()::text,'-',''));
 draft jsonb:='{"packages":[{"price":500}]}'::jsonb;
begin
 select user_id into strict actor_id from public.staff_profiles where role='admin' and is_active limit 1;
 insert into public.smv_vendors(business,category,city,phone,owner_name,profile,photo_paths,access_hash,plan,term,price,method,payment)
 values('QA rollback','Wedding photography','Delhi','9000000123','Test',draft,array['fixture.jpg'],encode(extensions.gen_random_bytes(32),'hex'),'free','monthly',0,'free','free') returning id,revision into v,rev;
 begin
  perform public.smv_vendor_choose_plan(v,gen_random_uuid(),rev,'premium','monthly',499,'publish',paid_ref,true,true);
  raise exception 'non-admin accepted';
 exception when insufficient_privilege then null; end;
 begin
  perform public.smv_vendor_choose_plan(v,actor_id,rev,'premium','monthly',499,'publish','',true,false);
  raise exception 'unpaid accepted';
 exception when raise_exception then if sqlerrm<>'Payment verification required' then raise; end if; end;
 begin
  perform public.smv_vendor_choose_plan(v,actor_id,rev,'premium','monthly',299,'publish',paid_ref,true,true);
  raise exception 'modified price accepted';
 exception when raise_exception then if sqlerrm<>'Invalid plan or amount' then raise; end if; end;
 begin
  perform public.smv_vendor_choose_plan(v,actor_id,rev,'premium','monthly',499,'publish',paid_ref,true,true);
  if not exists(select from public.smv_vendors where id=v and review='approved' and payment='verified' and plan='premium' and price=499 and expires_at>now()) then raise exception 'wrong plan';end if;
  if (select count(*) from public.smv_vendor_payments where vendor_id=v and reference=paid_ref)<>1 then raise exception 'receipt missing';end if;
  raise exception 'reset scenario';
 exception when raise_exception then if sqlerrm<>'reset scenario' then raise; end if; end;
 begin
  perform public.smv_vendor_choose_plan(v,actor_id,rev,'platinum','yearly',9999,'prepare','',true,false);
  if not exists(select from public.smv_vendors where id=v and review='pending' and payment='pending' and plan='platinum' and price=9999) then raise exception 'prepared plan is not pending';end if;
  begin
    perform public.smv_vendor_choose_plan(v,actor_id,rev,'basic','monthly',299,'publish',paid_ref,true,true);
    raise exception 'stale decision accepted';
  exception when raise_exception then if sqlerrm<>'Stale application' then raise; end if; end;
  raise exception 'reset scenario';
 exception when raise_exception then if sqlerrm<>'reset scenario' then raise; end if; end;
 perform public.smv_vendor_choose_plan(v,actor_id,rev,'free','monthly',0,'publish','',true,false);
 select revision into rev from public.smv_vendors where id=v and review='approved' and payment='free';
 perform public.smv_vendor_choose_plan(v,actor_id,rev,'premium','yearly',4999,'publish',paid_ref,true,true);
 if not exists(select from public.smv_vendors where id=v and review='approved' and payment='verified' and plan='premium' and price=4999 and expires_at>now()+interval '11 months') then raise exception 'annual upgrade not active';end if;
end $verify$;
select 'PASS' as admin_plan_approval;
rollback;
