-- Apply once to the existing RadSurvey database (or after schema.sql on a fresh DB).
-- Additive data migration: keep all original rows and values. Old clients default to v1.
alter table public.rad_responses
 add column survey_version smallint not null default 1,
 add column case_volume smallint,
 add column extra_time smallint,
 add column impact_actions smallint[],
 add column hip_frequency smallint,
 add column hip_management text,
 add column latest_problem text,
 add column latest_resolution text;

alter table public.rad_responses
 drop constraint rad_responses_issues_check,
 drop constraint rad_responses_check,
 drop constraint rad_responses_stage_check,
 add constraint rad_responses_version_check check (survey_version in (1,2)),
 add constraint rad_responses_issues_check check (
   array_ndims(issues)=1 and array_position(issues,null) is null and
   ((survey_version=1 and cardinality(issues) between 1 and 8 and issues <@ array[0,1,2,3,4,5,6,7,8]::smallint[])
   or (survey_version=2 and cardinality(issues) between 1 and 3 and issues <@ array[0,1,2,3,4,5,6,7,8,9]::smallint[]
       and (not(7=any(issues)) or issues=array[7]::smallint[])
       and (not(9=any(issues)) or issues=array[9]::smallint[])))),
 add constraint rad_responses_impact_check check (
   ((issues=array[7]::smallint[] or (survey_version=2 and issues=array[9]::smallint[])) and impact is null)
   or (not(7=any(issues)) and not(9=any(issues)) and impact is not null and impact between 1 and 5)),
 add constraint rad_responses_stage_check check (stage between 0 and (case when survey_version=1 then 6 else 7 end)),
 add constraint rad_responses_version_fields_check check (
   case when survey_version=1 then
    case_volume is null and extra_time is null and impact_actions is null and hip_frequency is null
    and hip_management is null and latest_problem is null and latest_resolution is null
   else
    suggestion is null
    and case_volume is not null and case_volume between 0 and 7
    and (case when frequency=4 then case_volume=0 and issues=array[9]::smallint[] and stage=7 and hip=2
       else case_volume between 1 and 7 and not(9=any(issues)) and stage<>7 end)
    and (case when impact is null then extra_time is null and impact_actions is null
       else extra_time is not null and extra_time between 0 and 6
       and impact_actions is not null and cardinality(impact_actions) between 1 and 4
       and array_ndims(impact_actions)=1 and array_position(impact_actions,null) is null
       and impact_actions <@ array[0,1,2,3,4,5]::smallint[]
       and (not(4=any(impact_actions)) or impact_actions=array[4]::smallint[])
       and (not(5=any(impact_actions)) or impact_actions=array[5]::smallint[]) end)
    and (case when hip=0 then hip_frequency is not null and hip_frequency between 0 and 4
       and coalesce(length(trim(hip_management)),0) between 1 and 800
       else hip_frequency is null and hip_management is null end)
    and ((latest_problem is null and latest_resolution is null)
       or (coalesce(length(trim(latest_problem)),0) between 1 and 800
           and coalesce(length(trim(latest_resolution)),0) between 1 and 800))
   end);
grant insert(survey_version,case_volume,extra_time,impact_actions,hip_frequency,hip_management,latest_problem,latest_resolution)
 on public.rad_responses to anon;
notify pgrst,'reload schema';
