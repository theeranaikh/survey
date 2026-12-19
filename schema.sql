-- Apply once in a new Supabase project. Keep the admin address outside Git.
begin;
create table public.rad_admins (
 email text primary key check (email = lower(email))
);
alter table public.rad_admins enable row level security;
revoke all on public.rad_admins from public, anon, authenticated;
grant select on public.rad_admins to authenticated;
create policy "Read own team membership" on public.rad_admins
 for select to authenticated using (
   email = lower(((select auth.jwt())->>'email'))
   and (select auth.uid()) is not null
   and coalesce(((select auth.jwt())->>'is_anonymous'),'false') = 'false'
 );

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
grant select on public.rad_responses to authenticated;
create policy "Team reads responses" on public.rad_responses
 for select to authenticated using ((select exists(select 1 from public.rad_admins)));
commit;
