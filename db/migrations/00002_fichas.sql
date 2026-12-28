-- As fichas dos pacientes e o registro de quem as abriu e mudou.

-- +goose Up
-- +goose StatementBegin

-- Só o nome e o WhatsApp são obrigatórios. A aplicação não apaga fichas: o
-- prontuário tem de ser guardado, e corrigir não pode esconder o que lá estava.
create table patients (
  id          uuid primary key, -- vem do formulário: dois toques no botão criam uma ficha só
  clinic_id   uuid not null default cur_clinic() references clinics,
  name        text not null check (length(name) between 1 and 120),
  social_name text not null default '' check (length(social_name) <= 120), -- se houver, é o que se mostra
  phone       text not null check (phone ~ '^[0-9]{10,11}$'), -- do responsável, se houver um
  birth       date,
  insured     boolean not null default false, -- convênio; senão, particular
  guardian    text not null default '' check (length(guardian) <= 120),
  kinship     text not null default '' check (kinship in ('', 'mae', 'pai', 'avos', 'outro')),
  allergies   text not null default '' check (length(allergies) <= 300),
  medicines   text not null default '' check (length(medicines) <= 300),
  conditions  text[] not null default '{}'
    check (conditions <@ array['pressao', 'diabetes', 'gravidez', 'coracao', 'sangra', 'asma']),
  notes       text not null default '' check (length(notes) <= 2000),
  health_on   date, -- quando a parte da saúde mudou pela última vez
  details     jsonb not null default '{}' check (jsonb_typeof(details) = 'object'), -- o que o CFO recomenda e é opcional
  created_at  timestamptz not null default now(),
  check ((guardian = '') = (kinship = ''))
);
create index patients_clinic on patients (clinic_id);

create table patient_log (
  id         bigint generated always as identity primary key,
  patient_id uuid not null references patients,
  user_id    uuid references users, -- vazio = fomos nós, direto no banco
  at         timestamptz not null default now(),
  kind       text not null check (kind in ('criou', 'abriu', 'mudou')),
  before     jsonb -- a ficha como estava antes da mudança
);
create index patient_log_patient on patient_log (patient_id, id);
create index patient_log_user on patient_log (user_id, patient_id, id);

-- Sem acentos nem maiúsculas, para procurar.
create function plain(s text) returns text language sql immutable as
  $$ select regexp_replace(normalize(lower(s), NFD), '[\u0300-\u036f]', '', 'g') $$;

create function log_patient_change() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if tg_op = 'INSERT' then
    insert into patient_log (patient_id, user_id, kind) values (new.id, cur_user(), 'criou');
  elsif new is distinct from old then
    insert into patient_log (patient_id, user_id, kind, before) values (new.id, cur_user(), 'mudou', to_jsonb(old));
  end if;
  return null;
end $$;
create trigger patients_log after insert or update on patients
  for each row execute function log_patient_change();

create function log_patient_open(p_id uuid) returns void
language sql security definer set search_path = public, pg_temp as $$
  insert into patient_log (patient_id, user_id, kind)
  select id, cur_user(), 'abriu' from patients where id = p_id and clinic_id = cur_clinic()
$$;

alter table patients    enable row level security;
alter table patient_log enable row level security;
create policy patients_clinic on patients using (clinic_id = cur_clinic()) with check (clinic_id = cur_clinic());
create policy patient_log_read on patient_log for select
  using (exists (select 1 from patients p where p.id = patient_id)); -- só as do consultório, pela política acima

revoke execute on function log_patient_change(), log_patient_open(uuid) from public;
grant execute on function log_patient_open(uuid) to app_user;
grant select on patients, patient_log to app_user;
-- O consultório não se escolhe: na criação sai de cur_clinic(), e depois não muda.
grant insert (id, name, social_name, phone, birth, insured, guardian, kinship, allergies, medicines, conditions, notes, health_on, details),
      update (name, social_name, phone, birth, insured, guardian, kinship, allergies, medicines, conditions, notes, health_on, details)
  on patients to app_user;
-- +goose StatementEnd
