-- A tabela de preços, os planos de tratamento e o endereço que sai na folha.

-- +goose Up
-- +goose StatementBegin
alter table clinics
  add column address text not null default '' check (length(address) <= 200),
  add column city    text not null default '' check (length(city) <= 80);

drop function save_clinic(text, text, text, text, int[], smallint, smallint, smallint, smallint);
create function save_clinic(p_person text, p_cro text, p_name text, p_phone text, p_weekdays int[],
  p_opens smallint, p_closes smallint, p_lunch_from smallint, p_lunch_to smallint, p_address text, p_city text) returns void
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
    update clinics set name = p_name, phone = p_phone, weekdays = p_weekdays, address = p_address, city = p_city,
      opens = p_opens, closes = p_closes, lunch_from = p_lunch_from, lunch_to = p_lunch_to where id = v_clinic;
  else
    insert into clinics (name, phone, weekdays, opens, closes, lunch_from, lunch_to, address, city)
    values (p_name, p_phone, p_weekdays, p_opens, p_closes, p_lunch_from, p_lunch_to, p_address, p_city) returning id into v_clinic;
    insert into members (user_id, clinic_id) values (cur_user(), v_clinic);
  end if;
end $$;
revoke execute on function save_clinic(text, text, text, text, int[], smallint, smallint, smallint, smallint, text, text) from public;
grant execute on function save_clinic(text, text, text, text, int[], smallint, smallint, smallint, smallint, text, text) to app_user;

-- O dinheiro é sempre em centavos.
create table prices (
  id         uuid primary key default gen_random_uuid(),
  clinic_id  uuid not null default cur_clinic() references clinics,
  kind       text not null check (kind in ('restauracao', 'canal', 'coroa', 'extracao', 'implante', 'selante', 'limpeza', 'outro')),
  name       text not null check (length(name) between 1 and 60),
  cents      integer not null check (cents between 0 and 99999999), -- zero = sem cobrança
  minutes    smallint not null check (minutes between 5 and 480),
  recall     text not null default '' check (recall in ('', '30d', '4s', '6m', '1a')), -- quando chamar de volta
  position   smallint not null default 100,
  removed    boolean not null default false,
  created_at timestamptz not null default now(),
  check (kind = 'outro' or not removed),
  unique (id, clinic_id)
);
create unique index prices_kind on prices (clinic_id, kind) where kind <> 'outro';
create unique index prices_name on prices (clinic_id, lower(name)) where not removed;

-- Um consultório novo começa com estes valores, que se mudam na tabela.
create function seed_prices() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  insert into prices (clinic_id, kind, name, cents, minutes, recall, position) values
    (new.id, 'outro', 'Avaliação', 0, 60, '', 1),
    (new.id, 'limpeza', 'Limpeza', 18000, 60, '6m', 2),
    (new.id, 'selante', 'Selante', 9000, 45, '', 3),
    (new.id, 'restauracao', 'Restauração', 26000, 60, '6m', 4),
    (new.id, 'canal', 'Canal', 98000, 90, '', 5),
    (new.id, 'coroa', 'Coroa', 145000, 120, '4s', 6),
    (new.id, 'extracao', 'Extração', 42000, 90, '', 7),
    (new.id, 'implante', 'Implante com coroa', 420000, 120, '1a', 8),
    (new.id, 'outro', 'Prótese removível', 180000, 120, '', 9),
    (new.id, 'outro', 'Manutenção do aparelho', 19000, 60, '', 10);
  return null;
end $$;
revoke execute on function seed_prices() from public;
create trigger clinics_prices after insert on clinics for each row execute function seed_prices();
-- Os que já existem recebem a mesma tabela.
insert into prices (clinic_id, kind, name, cents, minutes, recall, position)
select c.id, v.* from clinics c cross join (values
    ('outro', 'Avaliação', 0, 60, '', 1),
    ('limpeza', 'Limpeza', 18000, 60, '6m', 2),
    ('selante', 'Selante', 9000, 45, '', 3),
    ('restauracao', 'Restauração', 26000, 60, '6m', 4),
    ('canal', 'Canal', 98000, 90, '', 5),
    ('coroa', 'Coroa', 145000, 120, '4s', 6),
    ('extracao', 'Extração', 42000, 90, '', 7),
    ('implante', 'Implante com coroa', 420000, 120, '1a', 8),
    ('outro', 'Prótese removível', 180000, 120, '', 9),
    ('outro', 'Manutenção do aparelho', 19000, 60, '', 10)) v;

-- Um tratamento sem desenho nos dentes tem o nome que está na tabela.
alter table treatments
  add column name text not null default '' check (length(name) <= 60),
  drop constraint treatments_kind_check,
  drop constraint treatments_check,
  add constraint treatments_kind_check check (kind in ('restauracao', 'canal', 'coroa', 'extracao', 'implante', 'selante', 'limpeza', 'ausente', 'nasceu', 'outro')),
  add constraint treatments_check check ((kind in ('limpeza', 'outro')) = (tooth is null)),
  add check ((kind = 'outro') = (name <> ''));
grant insert (name) on treatments to app_user;

create table plans (
  id           uuid primary key default gen_random_uuid(),
  clinic_id    uuid not null default cur_clinic() references clinics,
  patient_id   uuid not null references patients,
  state        text not null default 'novo' check (state in ('novo', 'enviado', 'aprovado', 'recusado', 'descartado')),
  discount     integer not null default 0 check (discount >= 0),
  installments smallint not null default 1 check (installments between 1 and 12),
  sent_on      date,
  thinking_on  date, -- disse que ia pensar
  approved_on  date,
  declined_on  date,
  created_at   timestamptz not null default now(),
  check ((state = 'aprovado') = (approved_on is not null)),
  check ((state = 'recusado') = (declined_on is not null)),
  check (state <> 'enviado' or sent_on is not null),
  unique (id, patient_id)
);
create index plans_clinic on plans (clinic_id, state);
create index plans_patient on plans (patient_id);
-- Um de cada vez à espera de resposta.
create unique index plans_open on plans (patient_id) where state in ('novo', 'enviado');

-- O preço é o que se disse ao paciente: mudar a tabela não o altera.
create table plan_items (
  id           uuid primary key default gen_random_uuid(),
  plan_id      uuid not null,
  patient_id   uuid not null,
  treatment_id uuid not null,
  cents        integer not null check (cents between 0 and 99999999),
  position     smallint not null default 0,
  drew         boolean not null default false, -- a marca no dente nasceu com o plano
  removed      boolean not null default false,
  created_at   timestamptz not null default now(),
  unique (plan_id, treatment_id),
  foreign key (plan_id, patient_id) references plans (id, patient_id),
  foreign key (treatment_id, patient_id) references treatments (id, patient_id)
);
create index plan_items_treatment on plan_items (treatment_id);
create index plan_items_patient on plan_items (patient_id);

create table installments (
  id         uuid primary key default gen_random_uuid(),
  plan_id    uuid not null,
  patient_id uuid not null,
  number     smallint not null check (number >= 1),
  cents      integer not null check (cents > 0),
  due        date not null,
  removed    boolean not null default false, -- a aprovação foi desfeita
  created_at timestamptz not null default now(),
  foreign key (plan_id, patient_id) references plans (id, patient_id)
);
create unique index installments_number on installments (plan_id, number) where not removed;
create index installments_patient on installments (patient_id);

alter table patient_log drop constraint patient_log_what_check,
  add constraint patient_log_what_check check (what in ('ficha', 'dente', 'atendimento', 'correcao', 'retorno', 'horario', 'plano', 'item', 'parcela'));
create trigger plans_log after insert or update on plans for each row execute function log_item_change('plano');
create trigger plan_items_log after insert or update on plan_items for each row execute function log_item_change('item');
create trigger installments_log after insert or update on installments for each row execute function log_item_change('parcela');

alter table prices       enable row level security;
alter table plans        enable row level security;
alter table plan_items   enable row level security;
alter table installments enable row level security;
create policy prices_clinic on prices using (clinic_id = cur_clinic()) with check (clinic_id = cur_clinic());
create policy plans_clinic on plans using (clinic_id = cur_clinic())
  with check (clinic_id = cur_clinic() and exists (select 1 from patients p where p.id = patient_id));
create policy plan_items_clinic on plan_items
  using (exists (select 1 from patients p where p.id = patient_id)) with check (exists (select 1 from patients p where p.id = patient_id));
create policy installments_clinic on installments
  using (exists (select 1 from patients p where p.id = patient_id)) with check (exists (select 1 from patients p where p.id = patient_id));

grant select on prices, plans, plan_items, installments to app_user;
grant insert (kind, name, cents, minutes), update (name, cents, minutes, recall, removed) on prices to app_user;
grant insert (patient_id, state, discount, installments, sent_on),
      update (state, discount, installments, sent_on, thinking_on, approved_on, declined_on) on plans to app_user;
grant insert (plan_id, patient_id, treatment_id, cents, position, drew), update (cents, position, removed) on plan_items to app_user;
grant insert (plan_id, patient_id, number, cents, due), update (removed) on installments to app_user;
-- +goose StatementEnd
