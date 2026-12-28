-- O odontograma, os atendimentos e os retornos combinados.

-- +goose Up
-- +goose StatementBegin

-- O registro passa a dizer também o que mudou dentro da ficha.
alter table patient_log
  add column what text not null default 'ficha' check (what in ('ficha', 'dente', 'atendimento', 'correcao', 'retorno')),
  add column item uuid; -- a linha que mudou, quando não é a própria ficha
create index patient_log_item on patient_log (item, id);

create function today() returns date language sql stable as
  $$ select (now() at time zone 'America/Sao_Paulo')::date $$;

-- O que há em cada dente. Também guarda os que faltam e, nas crianças, os
-- permanentes que já nasceram. Tirar uma marca não a apaga.
create table treatments (
  id         uuid primary key default gen_random_uuid(),
  patient_id uuid not null references patients,
  kind       text not null check (kind in ('restauracao', 'canal', 'coroa', 'extracao', 'implante', 'selante', 'limpeza', 'ausente', 'nasceu')),
  tooth      smallint, -- número da FDI
  faces      text[] not null default '{}' check (faces <@ array['oclusal', 'mesial', 'distal', 'vestibular', 'lingual']),
  material   text not null default '' check (length(material) <= 40),
  state      text not null check (state in ('fazer', 'feito', 'veio')), -- veio: já estava assim quando a pessoa chegou
  done_on    date,
  sessions   smallint not null default 0 check (sessions >= 0),
  planned    smallint not null default 0 check (planned between 0 and 20), -- quantas sessões ao todo
  started_on date,
  found_on   date not null default today(), -- quando foi anotado
  removed    boolean not null default false,
  created_at timestamptz not null default now(),
  check ((kind = 'limpeza') = (tooth is null)),
  check (tooth between 11 and 85 and tooth % 10 between 1 and case when tooth < 50 then 8 else 5 end),
  check ((state = 'feito') = (done_on is not null)),
  check (faces = '{}' or kind = 'restauracao'),
  check (material = '' or kind in ('restauracao', 'coroa')),
  check (kind not in ('ausente', 'nasceu') or state = 'veio'),
  check (kind not in ('nasceu', 'implante') or tooth < 50),
  check (sessions <= planned)
);
create index treatments_patient on treatments (patient_id);
create unique index treatments_once on treatments (patient_id, kind, tooth) where not removed and kind in ('ausente', 'nasceu');

-- Um atendimento não se muda: o que estiver errado corrige-se por escrito, à parte.
create table visits (
  id         uuid primary key, -- vem do formulário, como na ficha
  patient_id uuid not null references patients,
  day        date not null,
  body       text not null check (length(body) between 1 and 5000),
  changes    jsonb not null default '[]' check (jsonb_typeof(changes) = 'array'), -- o que mudou nos dentes nesse dia
  author_id  uuid not null references users,
  author     text not null, -- o nome e o CRO como eram ao escrever
  cro        text not null,
  created_at timestamptz not null default now(),
  unique (id, patient_id)
);
create index visits_patient on visits (patient_id, day desc);

create table visit_corrections (
  id         uuid primary key,
  visit_id   uuid not null,
  patient_id uuid not null,
  body       text not null check (length(body) between 1 and 5000),
  author_id  uuid not null references users,
  author     text not null,
  cro        text not null,
  created_at timestamptz not null default now(),
  foreign key (visit_id, patient_id) references visits (id, patient_id)
);
create index visit_corrections_visit on visit_corrections (visit_id);

create table recalls (
  id         uuid primary key default gen_random_uuid(),
  patient_id uuid not null,
  visit_id   uuid not null, -- o atendimento em que se combinou
  reason     text not null check (length(reason) between 1 and 60),
  due        date not null,
  closed_on  date,
  created_at timestamptz not null default now(),
  foreign key (visit_id, patient_id) references visits (id, patient_id)
);
create index recalls_patient on recalls (patient_id);

-- Quem escreve é quem tem a sessão aberta: a aplicação não o pode dizer.
create function sign_record() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  select id, name, cro into strict new.author_id, new.author, new.cro from users where id = cur_user();
  return new;
end $$;
create trigger visits_sign before insert on visits for each row execute function sign_record();
create trigger visit_corrections_sign before insert on visit_corrections for each row execute function sign_record();

create function log_item_change() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if tg_op = 'INSERT' then
    insert into patient_log (patient_id, user_id, kind, what, item) values (new.patient_id, cur_user(), 'criou', tg_argv[0], new.id);
  elsif new is distinct from old then
    insert into patient_log (patient_id, user_id, kind, what, item, before)
    values (new.patient_id, cur_user(), 'mudou', tg_argv[0], new.id, to_jsonb(old));
  end if;
  return null;
end $$;
create trigger treatments_log after insert or update on treatments for each row execute function log_item_change('dente');
create trigger visits_log after insert on visits for each row execute function log_item_change('atendimento');
create trigger visit_corrections_log after insert on visit_corrections for each row execute function log_item_change('correcao');
create trigger recalls_log after insert or update on recalls for each row execute function log_item_change('retorno');

alter table treatments        enable row level security;
alter table visits            enable row level security;
alter table visit_corrections enable row level security;
alter table recalls           enable row level security;
-- Só as das fichas do consultório, pela política de patients.
create policy treatments_clinic on treatments
  using (exists (select 1 from patients p where p.id = patient_id)) with check (exists (select 1 from patients p where p.id = patient_id));
create policy visits_clinic on visits
  using (exists (select 1 from patients p where p.id = patient_id)) with check (exists (select 1 from patients p where p.id = patient_id));
create policy visit_corrections_clinic on visit_corrections
  using (exists (select 1 from patients p where p.id = patient_id)) with check (exists (select 1 from patients p where p.id = patient_id));
create policy recalls_clinic on recalls
  using (exists (select 1 from patients p where p.id = patient_id)) with check (exists (select 1 from patients p where p.id = patient_id));

revoke execute on function sign_record(), log_item_change() from public;
grant select on treatments, visits, visit_corrections, recalls to app_user;
grant insert (patient_id, kind, tooth, faces, material, state, done_on, sessions, planned, started_on),
      update (kind, tooth, faces, material, state, done_on, sessions, planned, started_on, removed)
  on treatments to app_user;
grant insert (id, patient_id, day, body, changes) on visits to app_user;
grant insert (id, visit_id, patient_id, body) on visit_corrections to app_user;
grant insert (patient_id, visit_id, reason, due), update (closed_on) on recalls to app_user;
-- +goose StatementEnd
