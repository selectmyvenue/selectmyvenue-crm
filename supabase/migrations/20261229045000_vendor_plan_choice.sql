-- Changing a subscription and publishing it must commit together.
create table public.smv_vendor_plan_decisions(
 id uuid primary key default gen_random_uuid(),
 vendor_id uuid not null references public.smv_vendors(id) on delete cascade,
 actor uuid not null,
 old_plan text not null, old_term text not null, selected_plan text not null, selected_term text not null,
 price integer not null, mode text not null check(mode in ('prepare','publish')),
 revision integer not null, decided_at timestamptz not null default now(),
 unique(vendor_id,revision)
);
alter table public.smv_vendor_plan_decisions enable row level security;
revoke all on public.smv_vendor_plan_decisions from public,anon,authenticated;
grant insert,select on public.smv_vendor_plan_decisions to service_role;

create function public.smv_vendor_choose_plan(
 p_id uuid,p_actor uuid,p_revision integer,p_plan text,p_term text,p_price integer,
 p_mode text,p_ref text,p_confirmed boolean,p_paid boolean)
returns text language plpgsql security invoker set search_path='' as $$
declare
 v public.smv_vendors; cost integer; photos int; packs int; result text; active_free boolean;
begin
 if p_actor is null or not exists(select 1 from public.staff_profiles where user_id=p_actor and role='admin' and is_active) then
   raise exception 'Admin required' using errcode='42501';
 end if;
 select * into strict v from public.smv_vendors where id=p_id for update;
 if v.revision is distinct from p_revision then raise exception 'Stale application'; end if;
 active_free:=(v.review='approved' and v.plan='free');
 if not (v.review='pending' or active_free) or v.next_plan is not null or v.reported_ref is not null
   or v.confirmed_ref is not null or v.payment not in ('free','pending') or v.portfolio_state='pending' then
   raise exception 'Resolve the existing payment or portfolio review first';
 end if;
 if p_confirmed is not true or coalesce(p_mode,'') not in ('prepare','publish')
    or coalesce(p_term,'') not in ('monthly','yearly')
    or (p_plan='free' and (active_free or p_term<>'monthly' or p_mode='prepare')) then
   raise exception 'Check the confirmed plan and billing term';
 end if;
 select case p_term when 'yearly' then a.annual else a.monthly end, a.photos, a.packs
 into cost,photos,packs from (values
   ('free',0,0,3,1),('basic',299,2999,10,3),('premium',499,4999,25,5),('platinum',999,9999,50,10)
 ) as a(plan,monthly,annual,photos,packs) where a.plan=p_plan;
 if cost is null or cost is distinct from p_price then raise exception 'Invalid plan or amount'; end if;
 if cardinality(v.photo_paths)>photos or jsonb_array_length(v.profile->'packages')>packs or
    (p_plan='free' and nullif(v.profile->>'instagram','') is not null) or
    (p_plan in ('free','basic') and nullif(v.profile->>'video','') is not null) then
   raise exception 'Portfolio exceeds the selected plan';
 end if;
 if p_mode='publish' and cost>0 then
    if p_paid is not true or coalesce(p_ref,'') !~ '^[A-Z0-9_-]{6,64}$' then raise exception 'Payment verification required'; end if;
 elsif coalesce(p_ref,'')<>'' or p_paid is not false then
    raise exception 'Payment details not applicable';
 end if;
 insert into public.smv_vendor_plan_decisions(vendor_id,actor,old_plan,old_term,selected_plan,selected_term,price,mode,revision)
 values(v.id,p_actor,v.plan,v.term,p_plan,p_term,cost,p_mode,v.revision);
 if active_free then
   update public.smv_vendors set next_plan=jsonb_build_object('plan',p_plan,'term',p_term,'price',cost,'submitted',now()),
     revision=revision+1 where id=p_id;
   if p_mode='prepare' then return 'payment_pending';end if;
   result:=public.smv_vendor_change_plan(p_id,p_actor,v.revision+1,p_ref,cost,'');
 else
   update public.smv_vendors set plan=p_plan,term=p_term,price=cost,
     payment=case when cost>0 then 'pending' else 'free' end,
     method=case when cost>0 then 'callback' else 'free' end,
     cleared_by=case when cost>0 then p_actor else null end,
     checkout_url=null,revision=revision+1 where id=p_id;
   if p_mode='prepare' then return 'payment_pending';end if;
   result:=public.smv_vendor_review(p_id,v.revision+1,p_actor,'approve',coalesce(p_ref,''),'');
 end if;
 return result;
end $$;
revoke all on function public.smv_vendor_choose_plan(uuid,uuid,integer,text,text,integer,text,text,boolean,boolean) from public,anon,authenticated;
grant execute on function public.smv_vendor_choose_plan(uuid,uuid,integer,text,text,integer,text,text,boolean,boolean) to service_role;
notify pgrst,'reload schema';
