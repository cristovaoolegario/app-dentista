-- Quem entra e o consultório. Postgres 16, aplicado por um dono que NÃO é o
-- utilizador da aplicação: para o dono, o isolamento por linha não vale.
--
-- A aplicação liga-se como app_user e define em cada transação quem está a pedir:
--   select set_config('app.user_id', $1, true);
-- O consultório nunca vem do pedido: sai de members, a partir da pessoa.

-- +goose Up
-- +goose StatementBegin
do $$ begin
  if not exists (select 1 from pg_roles where rolname = 'app_user') then
    create role app_user nologin;
  end if;
end $$;

create table users (
  id         uuid primary key default gen_random_uuid(),
  email      text not null unique check (email = lower(email)),
  name       text not null default '' check (length(name) <= 120),
  cro        text not null default '' check (cro ~ '^([A-Z]{2} [0-9]{1,6})?$'), -- 'SP 12345'; vazio = por preencher
  created_at timestamptz not null default now()
);

create table clinics (
  id         uuid primary key default gen_random_uuid(),
  name       text not null check (length(name) between 1 and 120),
  phone      text not null check (phone ~ '^[0-9]{10,11}$'), -- com DDD, só números
  weekdays   int[] not null check (cardinality(weekdays) > 0 and weekdays <@ array[1, 2, 3, 4, 5, 6]), -- 1 = segunda
  created_at timestamptz not null default now()
);

-- Por agora, cada pessoa está num consultório só.
create table members (
  user_id   uuid primary key references users on delete cascade,
  clinic_id uuid not null references clinics on delete cascade
);
create index members_clinic on members (clinic_id);

-- Os segredos guardam-se como SHA-256, nunca em claro. A aplicação não lê nem
-- escreve estas duas tabelas: só chama as funções auth_*.
create table login_tokens (
  token_hash bytea primary key,
  email      text not null,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '15 minutes',
  used_at    timestamptz
);
create index login_tokens_email on login_tokens (email, created_at);

create table sessions (
  token_hash bytea primary key,
  user_id    uuid not null references users on delete cascade,
  expires_at timestamptz not null default now() + interval '30 days'
);
create index sessions_user on sessions (user_id);

create function cur_user() returns uuid language sql stable as
  $$ select nullif(current_setting('app.user_id', true), '')::uuid $$;
create function cur_clinic() returns uuid
language sql stable security definer set search_path = public, pg_temp as
  $$ select clinic_id from members where user_id = cur_user() $$;

alter table users        enable row level security;
alter table clinics      enable row level security;
alter table members      enable row level security;
alter table login_tokens enable row level security; -- sem políticas: ninguém além do dono
alter table sessions     enable row level security;

create policy users_read   on users   for select using (id = cur_user());
create policy clinics_read on clinics for select using (id = cur_clinic());

-- false = já houve 3 pedidos para este e-mail nos últimos 15 minutos.
create function auth_request_link(p_email text, p_token_hash bytea) returns boolean
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  perform pg_advisory_xact_lock(hashtextextended(p_email, 0));
  delete from login_tokens where expires_at < now() - interval '1 day';
  if (select count(*) from login_tokens
       where email = p_email and created_at > now() - interval '15 minutes') >= 3 then
    return false;
  end if;
  insert into login_tokens (token_hash, email) values (p_token_hash, p_email);
  return true;
end $$;

-- Troca um link válido por uma sessão e, na primeira vez, cria a pessoa.
-- Sem linhas = link inventado, usado ou expirado.
create function auth_login(p_token_hash bytea, p_session_hash bytea) returns setof uuid
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_email text;
  v_user  uuid;
begin
  update login_tokens set used_at = now()
   where token_hash = p_token_hash and used_at is null and expires_at > now()
   returning email into v_email;
  if not found then return; end if;

  insert into users (email) values (v_email) on conflict (email) do nothing;
  select id into v_user from users where email = v_email;
  delete from sessions where expires_at < now();
  insert into sessions (token_hash, user_id) values (p_session_hash, v_user);
  return next v_user;
end $$;

create function auth_session_user(p_session_hash bytea) returns setof uuid
language sql stable security definer set search_path = public, pg_temp as $$
  select user_id from sessions where token_hash = p_session_hash and expires_at > now()
$$;

create function auth_logout(p_session_hash bytea) returns void
language sql security definer set search_path = public, pg_temp as $$
  delete from sessions where token_hash = p_session_hash
$$;

-- Guarda os dados da pessoa e do consultório dela. No primeiro acesso cria-o;
-- dois toques seguidos no botão não criam dois.
create function save_clinic(p_person text, p_cro text, p_name text, p_phone text, p_weekdays int[]) returns void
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
    update clinics set name = p_name, phone = p_phone, weekdays = p_weekdays where id = v_clinic;
  else
    insert into clinics (name, phone, weekdays) values (p_name, p_phone, p_weekdays) returning id into v_clinic;
    insert into members (user_id, clinic_id) values (cur_user(), v_clinic);
  end if;
end $$;

revoke execute on function
  auth_request_link(text, bytea), auth_login(bytea, bytea), auth_session_user(bytea),
  auth_logout(bytea), save_clinic(text, text, text, text, int[]), cur_clinic() from public;
grant execute on function
  auth_request_link(text, bytea), auth_login(bytea, bytea), auth_session_user(bytea),
  auth_logout(bytea), save_clinic(text, text, text, text, int[]), cur_clinic() to app_user;
grant usage on schema public to app_user;
grant select on users, clinics to app_user;
-- +goose StatementEnd
