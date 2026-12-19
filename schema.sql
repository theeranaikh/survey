-- Fresh Supabase projects only. Requires pgcrypto in extensions.
begin;
create table public.rad_responses (
 id uuid primary key,
 created_at timestamptz not null default now(),
 role smallint not null check (role between 0 and 5),
 role_other text,
 frequency smallint not null check (frequency between 0 and 4),
 issues smallint[] not null,
 issues_other text,
 impact smallint,
 stage smallint not null check (stage between 0 and 6),
 stage_other text,
 hip smallint not null check (hip between 0 and 2),
 detail text,
 suggestion text check (char_length(suggestion) <= 800),
 check (cardinality(issues) between 1 and 8 and array_ndims(issues)=1 and
   issues <@ array[0,1,2,3,4,5,6,7,8]::smallint[] and array_position(issues,null) is null),
 check ((issues = array[7]::smallint[] and impact is null)
    or (not (7 = any(issues)) and impact is not null and impact between 1 and 5)),
 check (case when role=5 then coalesce(length(trim(role_other)),0) between 1 and 160 else role_other is null end),
 check (case when 8=any(issues) then coalesce(length(trim(issues_other)),0) between 1 and 160 else issues_other is null end),
 check (case when stage=6 then coalesce(length(trim(stage_other)),0) between 1 and 160 else stage_other is null end),
 check (case when hip=0 then coalesce(length(trim(detail)),0) between 1 and 800 else detail is null end)
);
create index rad_response_time on public.rad_responses(created_at desc,id desc);
alter table public.rad_responses enable row level security;
revoke all on public.rad_responses from public, anon, authenticated;
grant insert(id,role,role_other,frequency,issues,issues_other,impact,stage,stage_other,hip,detail,suggestion)
 on public.rad_responses to anon;
create policy "Survey submission" on public.rad_responses
 for insert to anon with check (created_at=now() and id is not null and cardinality(issues)>0);
create schema rad_private;
revoke all on schema rad_private from public,anon,authenticated;
grant usage on schema rad_private to anon;
create table rad_private.gate (
 singleton boolean primary key default true check(singleton),
 pin_hash text not null, failures int not null default 0, locked_until timestamptz
);
create table rad_private.sessions (
 digest bytea primary key, valid_until timestamptz not null
);
alter table rad_private.gate enable row level security;
alter table rad_private.sessions enable row level security;
revoke all on all tables in schema rad_private from public,anon,authenticated;

create function rad_private.access_dashboard(operation text,credential text,skip_rows integer)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 g rad_private.gate%rowtype;
 secret text;
 key_hash bytea;
 data jsonb;
begin
 if auth.uid() is not null or credential is null then return '{"error":"denied"}'; end if;
 if operation='login' then
  if credential !~ '^[0-9]{6}$' then return '{"error":"denied"}'; end if;
  select * into g from rad_private.gate where singleton for update;
  if not found then return '{"error":"unconfigured"}'; end if;
  if g.locked_until>clock_timestamp() then return '{"error":"locked"}'; end if;
  if extensions.crypt(credential,g.pin_hash) is distinct from g.pin_hash then
   if g.failures>=4 then
    update rad_private.gate set failures=0,locked_until=clock_timestamp()+interval '15 minutes' where singleton;
    return '{"error":"locked"}';
   end if;
   update rad_private.gate set failures=failures+1 where singleton;
   return '{"error":"denied"}';
  end if;
  update rad_private.gate set failures=0,locked_until=null where singleton;
  delete from rad_private.sessions where valid_until<=clock_timestamp();
  secret:=encode(extensions.gen_random_bytes(32),'hex');
  insert into rad_private.sessions values(extensions.digest(secret,'sha256'),clock_timestamp()+interval '30 minutes');
  return jsonb_build_object('session',secret);
 end if;
 if credential !~ '^[0-9a-f]{64}$' then return '{"error":"denied"}'; end if;
 key_hash:=extensions.digest(credential,'sha256');
 if operation='logout' then
  delete from rad_private.sessions where digest=key_hash;
  return '{"ok":true}';
 end if;
 if operation='list' and skip_rows>=0 and exists(
  select 1 from rad_private.sessions where digest=key_hash and valid_until>clock_timestamp()
 ) then
  select coalesce(jsonb_agg(r),'[]'::jsonb) into data from
   (select * from public.rad_responses order by created_at desc,id desc limit 250 offset skip_rows) r;
  return jsonb_build_object('rows',data);
 end if;
 return '{"error":"expired"}';
end;
$$;
revoke all on function rad_private.access_dashboard(text,text,integer) from public,anon,authenticated;
grant execute on function rad_private.access_dashboard(text,text,integer) to anon;
create function public.rad_dashboard(operation text,credential text,skip_rows integer default 0)
returns jsonb language plpgsql security invoker set search_path='' as $$
begin
 return rad_private.access_dashboard(operation,credential,skip_rows);
end;
$$;
revoke all on function public.rad_dashboard(text,text,integer) from public,anon,authenticated;
grant execute on function public.rad_dashboard(text,text,integer) to anon;
notify pgrst,'reload schema';
commit;
