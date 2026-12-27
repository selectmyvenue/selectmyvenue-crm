-- Run inside BEGIN/ROLLBACK on a test database or production with an explicit rollback.
-- Synthetic venues have no partner profiles and therefore no recipient for notifications.
DO $test$
DECLARE
 staff uuid:=gen_random_uuid(); administrator uuid; qa_lead_id bigint; other_id bigint;
 good uuid:=gen_random_uuid(); wrong_food uuid:=gen_random_uuid(); wrong_price uuid:=gen_random_uuid();
 data jsonb; venue jsonb; req jsonb; saved jsonb; blocked boolean; n integer;
BEGIN
 select user_id into administrator from public.staff_profiles where role='admin' and is_active limit 1;
 if administrator is null then raise exception 'Admin fixture prerequisite missing'; end if;
 insert into auth.users(id,aud,role,email) values(staff,'authenticated','authenticated','smv-assignment-qa-'||staff||'@example.invalid');
 insert into public.staff_profiles(user_id,full_name,role,is_active) values(staff,'Synthetic assignment QA','agent',true);
 insert into public.customer_enquiries(customer_name,mobile,location,preferred_area,occasion,source,event_date,guests,budget_per_person,food_preference,status,assigned_to)
 values('Synthetic QA assignment','9999999991','Delhi','Saket','Wedding','Internal QA',current_date+30,120,1000,'Dinner [Veg]','new',staff) returning id into qa_lead_id;
 insert into public.customer_enquiries(customer_name,mobile,location,occasion,source,event_date,guests,budget_per_person,food_preference,status)
 values('Synthetic QA out of scope','9999999992','Delhi','Wedding','Internal QA',current_date+30,120,1000,'Dinner [Veg]','new') returning id into other_id;
 insert into public.venues(id,venue_name,venue_type,city,area,venue_status,verification_status,public_listing_enabled,plan_status,capacity_min,capacity_max,price_min_per_person,food_veg,food_non_veg,event_types,public_profile_details)
 values
 (good,'Synthetic QA valid '||good,'Banquet Hall','Delhi','Saket','approved','verified',true,'trialing',60,200,800,true,false,array['Wedding'],'{"dinnerVeg":900,"spaces":[{"kind":"Indoor Banquet Hall","name":"Main hall","seated":130,"floating":180}]}'),
 (wrong_food,'Synthetic QA food '||wrong_food,'Banquet Hall','Delhi','Saket','approved','verified',true,'trialing',60,200,800,false,true,array['Wedding'],'{"dinnerVeg":900}'),
 (wrong_price,'Synthetic QA price '||wrong_price,'Banquet Hall','Delhi','Saket','approved','verified',true,'trialing',60,200,800,true,false,array['Wedding'],'{"dinnerVeg":1600}');
 -- Employee with no scope has no assignment access.
 perform set_config('request.jwt.claims',jsonb_build_object('sub',staff,'role','authenticated')::text,true);
 perform set_config('request.jwt.claim.sub',staff::text,true);
 set local role authenticated;
 if public.smv_team_assignment('status','{}')->>'scope'<>'none' then raise exception 'Default scope incorrect'; end if;
 blocked:=false; begin perform public.smv_team_assignment('matches',jsonb_build_object('lead',qa_lead_id));exception when insufficient_privilege then blocked:=true;end;
 if not blocked then raise exception 'Off scope was bypassed';end if;
 reset role;
 -- Admin can grant own scope; employee cannot grant itself additional access.
 perform set_config('request.jwt.claims',jsonb_build_object('sub',administrator,'role','authenticated')::text,true);
 perform set_config('request.jwt.claim.sub',administrator::text,true);
 set local role authenticated;
 if public.smv_team_assignment('status','{}')->>'scope'<>'all' then raise exception 'Admin scope incorrect';end if;
 perform public.smv_team_assignment('set_scope',jsonb_build_object('employee',staff,'scope','own','previous','none'));
 reset role;
 perform set_config('request.jwt.claims',jsonb_build_object('sub',staff,'role','authenticated')::text,true);
 perform set_config('request.jwt.claim.sub',staff::text,true);
 set local role authenticated;
 blocked:=false;begin perform public.smv_team_assignment('matches',jsonb_build_object('lead',other_id));exception when insufficient_privilege then blocked:=true;end;
 if not blocked then raise exception 'Own scope bypassed';end if;
 blocked:=false;begin perform public.smv_team_assignment('set_scope',jsonb_build_object('employee',staff,'scope','all','previous','own'));exception when insufficient_privilege then blocked:=true;end;
 if not blocked then raise exception 'Scope escalation';end if;
 data:=public.smv_team_assignment('matches',jsonb_build_object('lead',qa_lead_id));
 if data->'lead' ? 'mobile' or data->'lead' ? 'email' then raise exception 'Matching snapshot exposed contact details';end if;
 select x into venue from jsonb_array_elements(data->'venues') x where x->>'id'=good::text;
 if venue is null or venue->'public_profile_details'->>'dinnerVeg'<>'900' or venue->'public_profile_details'->'spaces'->0->>'name'<>'Main hall' then raise exception 'Missing meal or event-space evidence';end if;
 for venue in select x from jsonb_array_elements(data->'venues') x where x->>'id' in (wrong_food::text,wrong_price::text) loop
   req:=jsonb_build_object('lead',qa_lead_id,'ids',jsonb_build_array(venue->>'id'),'version',data->>'version','versions',jsonb_build_object(venue->>'id',venue->>'updated_at'));
   blocked:=false;begin perform public.smv_team_assignment('save',req);exception when others then if SQLERRM like 'Capacity, budget, rooms or food conflict%' then blocked:=true;else raise;end if;end;
   if not blocked then raise exception 'Meal price or food conflict accepted';end if;
 end loop;
 select x into venue from jsonb_array_elements(data->'venues') x where x->>'id'=good::text;
 req:=jsonb_build_object('lead',qa_lead_id,'ids',jsonb_build_array(good),'version',data->>'version','versions',jsonb_build_object(good,venue->>'updated_at'));
 saved:=public.smv_team_assignment('save',req);
 if saved->>'assigned'<>'1' then raise exception 'Valid assignment did not save';end if;
 blocked:=false;begin perform public.smv_team_assignment('save',req);exception when others then if SQLERRM like 'Lead or assignment changed%' then blocked:=true;else raise;end if;end;
 if not blocked then raise exception 'Stale duplicate accepted';end if;
 data:=public.smv_team_assignment('matches',jsonb_build_object('lead',qa_lead_id));
 select x into venue from jsonb_array_elements(data->'venues') x where x->>'id'=good::text;
 if venue->>'prior'<>'assigned' then raise exception 'Existing assignment not detected';end if;
 reset role;
 select count(*) into n from public.venue_enquiry_assignments where enquiry_id=qa_lead_id and venue_id=good and assigned_by=staff;
 if n<>1 then raise exception 'Assignment attribution incorrect';end if;
 select count(*) into n from public.crm_activity_log where lead_id=qa_lead_id and created_by=staff and activity_type='employee_assignment';
 if n<>1 then raise exception 'Audit history incorrect';end if;
 update public.staff_profiles set is_active=false where user_id=staff;
 set local role authenticated;
 blocked:=false;begin perform public.smv_team_assignment('status','{}');exception when insufficient_privilege then blocked:=true;end;
 if not blocked then raise exception 'Inactive employee still has access';end if;
 reset role;
END $test$;
