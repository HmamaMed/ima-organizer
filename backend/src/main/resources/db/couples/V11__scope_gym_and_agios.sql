alter table library_exercises add column couple_id uuid references couples(id);
alter table programmes add column couple_id uuid references couples(id);
alter table exercise_ticks add column couple_id uuid references couples(id);
alter table workout_logs add column couple_id uuid references couples(id);
alter table agios add column couple_id uuid references couples(id);

-- Bind existing personal-app rows only to the original couple recorded by the import.
-- Rows without proven ownership stay unscoped and are invisible through the couples API.
update library_exercises set couple_id = (
    select c.id from personal_import_runs i join couples c on c.id = i.couple_id
    where i.source_schema = 'public'
);
update programmes set couple_id = (
    select c.id from personal_import_runs i join couples c on c.id = i.couple_id
    where i.source_schema = 'public'
);
update exercise_ticks t set couple_id = i.couple_id
from personal_import_runs i join couple_memberships m on m.couple_id = i.couple_id
where i.source_schema = 'public' and m.user_id = t.user_id;
update workout_logs w set couple_id = i.couple_id
from personal_import_runs i join couple_memberships m on m.couple_id = i.couple_id
where i.source_schema = 'public' and m.user_id = w.user_id;
update agios a set couple_id = i.couple_id
from personal_import_runs i join couple_memberships m on m.couple_id = i.couple_id
where i.source_schema = 'public' and m.user_id = a.user_id;

create index library_exercises_couple_name_idx on library_exercises(couple_id, name);
create index programmes_couple_created_idx on programmes(couple_id, created_at desc);
create index exercise_ticks_couple_date_idx on exercise_ticks(couple_id, tick_date);
create index workout_logs_couple_completed_idx on workout_logs(couple_id, completed_at desc);
create index agios_couple_date_idx on agios(couple_id, credit_date desc, created_at desc);
