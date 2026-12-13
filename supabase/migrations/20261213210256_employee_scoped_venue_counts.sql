-- One read per 50-row page. Keep role, active staff and owner checks in assigned_ids().
create or replace function smv_private.employee_venue_counts(p_ids bigint[])
returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_object_agg(enquiry_id, n), '{}'::jsonb)
  from (
    select a.enquiry_id, count(distinct a.venue_id) as n
    from public.venue_enquiry_assignments a
    where a.enquiry_id = any(p_ids[1:50])
      and a.assignment_status <> 'cancelled'
      and a.enquiry_id in (select smv_private.assigned_ids())
    group by a.enquiry_id
  ) as counts;
$$;
create or replace function public.smv_employee_venue_counts(p_ids bigint[])
returns jsonb language sql stable security invoker set search_path = '' as $$
  select smv_private.employee_venue_counts(p_ids);
$$;
revoke all on function smv_private.employee_venue_counts(bigint[]), public.smv_employee_venue_counts(bigint[]) from public, anon, authenticated;
grant execute on function smv_private.employee_venue_counts(bigint[]), public.smv_employee_venue_counts(bigint[]) to authenticated;
