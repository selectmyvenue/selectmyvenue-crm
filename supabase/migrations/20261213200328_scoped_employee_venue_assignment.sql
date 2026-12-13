-- Employee assignment rights are separate from staff and partner roles.
create table smv_private.assignment_rights (
 user_id uuid primary key references public.staff_profiles(user_id) on delete cascade,
 scope text not null check(scope in ('own','all'))
);
create table smv_private.assignment_access_history (
 changed_at timestamptz not null default clock_timestamp(), actor uuid, employee uuid not null,
 previous_scope text not null, new_scope text not null
);
alter table smv_private.assignment_rights enable row level security;
alter table smv_private.assignment_access_history enable row level security;
revoke all on smv_private.assignment_rights, smv_private.assignment_access_history from public,anon,authenticated;
create function smv_private.clear_assignment_rights() returns trigger language plpgsql security definer set search_path='' as $$
declare old_scope text;
begin
 if new.is_active is not true or new.role <> 'agent' then
   delete from smv_private.assignment_rights where user_id=new.user_id returning scope into old_scope;
   if found then insert into smv_private.assignment_access_history(actor,employee,previous_scope,new_scope) values(auth.uid(),new.user_id,old_scope,'none'); end if;
 end if;
 return new;
end $$;
revoke all on function smv_private.clear_assignment_rights() from public,anon,authenticated;
create trigger smv_clear_assignment_rights after update of is_active, role on public.staff_profiles for each row execute function smv_private.clear_assignment_rights();

create function smv_private.team_assignment(p_action text,p_input jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
 actor_id uuid:=auth.uid(); actor_role text; actor_name text; target_id uuid; access_level text:='none';
 desired text; result jsonb; lead public.customer_enquiries%rowtype; v public.venues%rowtype;
 current_venues jsonb; version_token text; ids uuid[]; eligible int:=0; selected_names text[]:='{}';
begin
 select role,full_name into actor_role,actor_name from public.staff_profiles where user_id=actor_id and is_active for share;
 if not found or actor_role not in ('admin','agent') then raise exception 'Active staff required' using errcode='42501'; end if;
 if p_action in ('permissions','set_scope') then
   if actor_role<>'admin' then raise exception 'Administrator required' using errcode='42501'; end if;
   if p_action='permissions' then
     return coalesce((select jsonb_object_agg(user_id,scope) from smv_private.assignment_rights),'{}');
   end if;
   target_id:=(p_input->>'employee')::uuid; desired:=p_input->>'scope';
   perform 1 from public.staff_profiles where user_id=target_id and role='agent' and is_active for update;
   if not found or desired is null or desired not in ('none','own','all') then raise exception 'Choose an active employee and valid access'; end if;
   access_level:=coalesce((select scope from smv_private.assignment_rights where user_id=target_id),'none');
   if access_level is distinct from (p_input->>'previous') then raise exception 'Permissions changed. Refresh and review again.'; end if;
   if desired='none' then delete from smv_private.assignment_rights where user_id=target_id;
   else insert into smv_private.assignment_rights values(target_id,desired) on conflict(user_id) do update set scope=excluded.scope; end if;
   insert into smv_private.assignment_access_history(actor,employee,previous_scope,new_scope) values(actor_id,target_id,access_level,desired);
   return jsonb_build_object('scope',desired);
 end if;
 if actor_role='admin' then access_level:='all';
 else access_level:=coalesce((select scope from smv_private.assignment_rights where user_id=actor_id for share),'none'); end if;
 if p_action='status' then
   select jsonb_build_object('scope',access_level,'all',count(*),'new',count(*) filter(where c.status='new'),
     'interested',count(*) filter(where c.status='interested'),'call-back',count(*) filter(where c.call_outcome='Call Back'),
     'follow-up',count(*) filter(where c.status='follow-up'),'not-pick',count(*) filter(where c.status='not-pick' or c.call_outcome='Not Picked'),
     'assigned',count(*) filter(where (access_level='all' or (access_level='own' and c.assigned_to=actor_id))
       and exists(select 1 from public.venue_enquiry_assignments a where a.enquiry_id=c.id and a.assignment_status<>'cancelled')))
    into result from public.customer_enquiries c;
   return result;
 end if;
 if access_level='none' or p_action is null or p_action not in ('matches','save') then
   raise exception 'Venue assignment permission required' using errcode='42501';
 end if;
 select * into lead from public.customer_enquiries c where c.id=(p_input->>'lead')::bigint
   and (access_level='all' or c.assigned_to=actor_id) for update;
 if not found then raise exception 'Lead outside your assignment scope' using errcode='42501'; end if;
 if lead.status in ('converted','closed','lost','booked','not-interested') or lead.call_outcome='Wrong Number'
    or lead.event_date < (now() at time zone 'Asia/Kolkata')::date then
   raise exception 'Review lead status, contact and event date before assigning.';
 end if;
 select coalesce(jsonb_object_agg(a.venue_id,a.assignment_status),'{}') into current_venues
   from public.venue_enquiry_assignments a where a.enquiry_id=lead.id;
 version_token:=md5(lead.updated_at::text||current_venues::text);
 if p_action='matches' then
   select coalesce(jsonb_agg(jsonb_build_object('id',id,'venue_name',venue_name,'venue_type',venue_type,'city',city,'area',area,
      'address',address,'latitude',latitude,'longitude',longitude,'capacity_min',capacity_min,'capacity_max',capacity_max,
      'price_min_per_person',price_min_per_person,'price_max_per_person',price_max_per_person,'room_count',room_count,
      'food_veg',food_veg,'food_non_veg',food_non_veg,'rooms_available',rooms_available,'parking_available',parking_available,
      'indoor_available',indoor_available,'outdoor_available',outdoor_available,'event_types',event_types,'facilities',facilities,
      'description',description,'venue_status',venue_status,'verification_status',verification_status,'updated_at',updated_at,
      'prior',current_venues->>id::text) order by venue_name,id),'[]') into result
    from public.venues x where venue_status='approved' and verification_status='verified' and public_listing_enabled is true
    and coalesce(plan_status,'') not in ('paused','cancelled')
    and not exists(select 1 from public.venue_assignment_exclusions ex where ex.venue_id=x.id and ex.restored_at is null);
   return jsonb_build_object('venues',result,'version',version_token,'lead',to_jsonb(lead)-'mobile'-'email');
 end if;
 if version_token is null or version_token is distinct from p_input->>'version' then raise exception 'Lead or assignment changed. Reopen matches to review.'; end if;
 if jsonb_typeof(p_input->'ids') is distinct from 'array' or jsonb_array_length(p_input->'ids') not between 1 and 9 then raise exception 'Select 1 to 9 venues'; end if;
 select array_agg(distinct value::uuid) into ids from jsonb_array_elements_text(p_input->'ids');
 if cardinality(ids)<>jsonb_array_length(p_input->'ids') then raise exception 'Duplicate selection'; end if;
 for v in select * from public.venues x where x.id=any(ids) and venue_status='approved' and verification_status='verified'
    and public_listing_enabled is true and coalesce(plan_status,'') not in ('paused','cancelled')
    and not exists(select 1 from public.venue_assignment_exclusions ex where ex.venue_id=x.id and ex.restored_at is null)
    order by x.id for share loop
   if current_venues ? v.id::text then raise exception 'Previously assigned. Ask an administrator to review.'; end if;
   if (p_input->'versions'->>v.id::text)::timestamptz is distinct from v.updated_at then raise exception 'Venue changed. Reopen matches.'; end if;
   if (lead.guests>0 and (lead.guests<v.capacity_min or lead.guests>v.capacity_max))
     or (lead.rooms_required>0 and (v.rooms_available is false or v.room_count<lead.rooms_required))
     or (lead.budget_per_person>0 and v.price_min_per_person>lead.budget_per_person*1.15)
     or (lower(lead.food_preference) in ('veg','vegetarian','both') and v.food_veg is false)
     or (lower(lead.food_preference) in ('non-veg','non veg','nonveg','both') and v.food_non_veg is false)
    then raise exception 'Capacity, budget, rooms or food conflict. Review the saved brief.'; end if;
   eligible:=eligible+1; selected_names:=array_append(selected_names,v.venue_name);
 end loop;
 if eligible<>cardinality(ids) then raise exception 'A venue is unavailable or hidden. Reopen matches.'; end if;
 insert into public.venue_enquiry_assignments(enquiry_id,venue_id,assignment_status,assigned_by)
   select lead.id,vid,'assigned',actor_id from unnest(ids) vid;
 insert into public.crm_activity_log(lead_id,activity_type,description,new_value,created_by)
   values(lead.id,'employee_assignment',actor_name||' assigned '||array_to_string(selected_names,', '),to_jsonb(ids)::text,actor_id);
 return jsonb_build_object('assigned',eligible);
end $$;
create function public.smv_team_assignment(p_action text,p_input jsonb default '{}') returns jsonb
 language sql security invoker set search_path='' as $$ select smv_private.team_assignment(p_action,p_input) $$;
create function smv_private.assigned_ids() returns setof bigint language sql stable security definer set search_path='' as $$
 select distinct a.enquiry_id from public.venue_enquiry_assignments a join public.customer_enquiries c on c.id=a.enquiry_id
 join public.staff_profiles s on s.user_id=auth.uid() and s.is_active left join smv_private.assignment_rights r on r.user_id=s.user_id
 where a.assignment_status<>'cancelled' and (s.role='admin' or (s.role='agent' and (r.scope='all' or (r.scope='own' and c.assigned_to=s.user_id))))
$$;
create function public.smv_employee_assigned_leads() returns setof public.customer_enquiries language sql stable security invoker set search_path='' as $$
 select c.* from public.customer_enquiries c where c.id in (select smv_private.assigned_ids())
$$;
revoke all on function smv_private.team_assignment(text,jsonb),public.smv_team_assignment(text,jsonb),smv_private.assigned_ids(),public.smv_employee_assigned_leads() from public,anon,authenticated;
grant execute on function smv_private.team_assignment(text,jsonb),public.smv_team_assignment(text,jsonb),smv_private.assigned_ids(),public.smv_employee_assigned_leads() to authenticated;
notify pgrst,'reload schema';
