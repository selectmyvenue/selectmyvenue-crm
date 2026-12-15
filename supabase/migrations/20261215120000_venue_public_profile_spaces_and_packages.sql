-- Only fields intended for the customer profile belong in this object.
alter table public.venues add column public_profile_details jsonb not null default '{}'::jsonb
  constraint venue_public_details_object check (
    jsonb_typeof(public_profile_details) = 'object'
    and (not (public_profile_details ? 'spaces') or jsonb_typeof(public_profile_details -> 'spaces')='array')
  );

-- Fetch the additional fields on a single venue page only. Keep directory results lean.
create or replace function public.smv_venue_profile_details(p_venue_id uuid)
returns jsonb language sql stable security definer set search_path = ''
as $profile$
  select jsonb_build_object(
    'details', v.public_profile_details,
    'indoor', v.indoor_available is true,
    'outdoor', v.outdoor_available is true,
    'outsideCatering', v.outside_catering_allowed is true,
    'alcohol', v.alcohol_allowed is true,
    'parking', v.parking_capacity,
    'areas', (select jsonb_object_agg(k, jsonb_build_object(
      'available', v.area_features->k->'available' = 'true'::jsonb,
      'capacity', case when (v.area_features->k->>'capacity') ~ '^[0-9]{1,7}$'
                         then (v.area_features->k->>'capacity')::int end))
      from unnest(array['lawn','open_area','outdoor_space']) k),
    'amenities', array(select distinct trim(f) from unnest(v.facilities) f
      where lower(trim(f)) = any(array['dj', 'dance floor', 'bridal room', 'stage', 'sound system', 'led screen', 'pool', 'valet parking', 'wi-fi', 'air conditioning', 'lift', 'power backup', 'projector', 'conference room', 'mehendi / sangeet space', 'wheelchair access', 'accessible washroom', 'ramp', 'green room', 'kids’ play area', 'changing room', 'first aid', 'baby care room', 'private entrance', 'separate dining area', 'service lift', 'breakout rooms', 'microphones', 'video conferencing', 'whiteboard', 'business centre', 'ev charging', 'bus parking', 'cloakroom', 'rain backup', 'outdoor seating', 'rooftop', 'mandap', 'live counters', 'buffet', 'sit-down dining', 'jain food', 'vegan menu', 'in-house kitchen', 'soundproof hall', 'dedicated event manager']) order by 1)
  )
  from public.venues v
  where v.id=p_venue_id and v.venue_status='approved'
    and v.verification_status='verified' and v.public_listing_enabled is true
$profile$;
revoke all on function public.smv_venue_profile_details(uuid) from public;
grant execute on function public.smv_venue_profile_details(uuid) to anon, authenticated, service_role;
notify pgrst, 'reload schema';
