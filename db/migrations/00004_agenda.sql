-- A agenda, o horário do consultório e os retornos de quem não veio ou desmarcou.

-- +goose Up
-- +goose StatementBegin

-- Em minutos desde a meia-noite.
alter table clinics
  add column opens      smallint not null default 510,
  add column closes     smallint not null default 1080,
  add column lunch_from smallint default 720, -- vazio = sem almoço
  add column lunch_to   smallint default 840,
  add check (opens >= 0 and opens < closes and closes <= 1440),
  add check ((lunch_from is null) = (lunch_to is null)),
  add check (lunch_from >= opens and lunch_from < lunch_to and lunch_to <= closes);

drop function save_clinic(text, text, text, text, int[]);
create function save_clinic(p_person text, p_cro text, p_name text, p_phone text, p_weekdays int[],
  p_opens smallint, p_closes smallint, p_lunch_from smallint, p_lunch_to smallint) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_clinic uuid;
begin
  update users set name = p_person, cro = p_cro where id = cur_user();
  if not found then
    raise exception 'sem sessão' using errcode = 'insufficient_privilege';
  end if;
  select clinic_id into v_clinic from members where user_id = cur_user();
  if found then
    update clinics set name = p_name, phone = p_phone, weekdays = p_weekdays,
      opens = p_opens, closes = p_closes, lunch_from = p_lunch_from, lunch_to = p_lunch_to where id = v_clinic;
  else
    insert into clinics (name, phone, weekdays, opens, closes, lunch_from, lunch_to)
    values (p_name, p_phone, p_weekdays, p_opens, p_closes, p_lunch_from, p_lunch_to) returning id into v_clinic;
    insert into members (user_id, clinic_id) values (cur_user(), v_clinic);
  end if;
end $$;
revoke execute on function save_clinic(text, text, text, text, int[], smallint, smallint, smallint, smallint) from public;
grant execute on function save_clinic(text, text, text, text, int[], smallint, smallint, smallint, smallint) to app_user;

alter table treatments add unique (id, patient_id);

-- Desmarcar não apaga: a linha fica, e o horário volta a estar livre.
create table appointments (
  id           uuid primary key, -- vem do formulário, como na ficha
  clinic_id    uuid not null default cur_clinic() references clinics,
  patient_id   uuid not null references patients,
  day          date not null,
  start        smallint not null check (start >= 0),
  minutes      smallint not null check (minutes between 5 and 480),
  what         text not null check (length(what) between 1 and 60),
  treatment_id uuid,
  state        text not null default 'marcado' check (state in ('marcado', 'confirmou', 'chegou', 'faltou', 'desmarcado')),
  cancelled_by text not null default '' check (cancelled_by in ('', 'paciente', 'consultorio')),
  recalled     boolean not null default false, -- foi marcado a partir de um retorno
  visit_id     uuid, -- o atendimento que se registrou
  created_at   timestamptz not null default now(),
  check (start + minutes <= 1440),
  check ((state = 'desmarcado') = (cancelled_by <> '')),
  unique (id, patient_id),
  foreign key (treatment_id, patient_id) references treatments (id, patient_id),
  foreign key (visit_id, patient_id) references visits (id, patient_id)
);
create index appointments_day on appointments (clinic_id, day);
create index appointments_patient on appointments (patient_id, day);

-- Um retorno nasce num atendimento, ou de um horário a que a pessoa não veio.
alter table recalls
  alter column visit_id drop not null,
  add column appointment_id uuid,
  add column treatment_id   uuid,
  add column why            text not null default '' check (why in ('', 'faltou', 'desmarcado')),
  add column messaged_on    date,
  add foreign key (appointment_id, patient_id) references appointments (id, patient_id),
  add foreign key (treatment_id, patient_id) references treatments (id, patient_id),
  add check ((why = '') = (visit_id is not null) and (why = '') = (appointment_id is null));

alter table patient_log drop constraint patient_log_what_check,
  add constraint patient_log_what_check check (what in ('ficha', 'dente', 'atendimento', 'correcao', 'retorno', 'horario'));
create trigger appointments_log after insert or update on appointments for each row execute function log_item_change('horario');

alter table appointments enable row level security;
create policy appointments_clinic on appointments using (clinic_id = cur_clinic())
  with check (clinic_id = cur_clinic() and exists (select 1 from patients p where p.id = patient_id));

grant select on appointments to app_user;
grant insert (id, patient_id, day, start, minutes, what, treatment_id, recalled),
      update (day, start, minutes, state, cancelled_by, visit_id)
  on appointments to app_user;
grant insert (appointment_id, treatment_id, why), update (messaged_on) on recalls to app_user;
-- +goose StatementEnd
