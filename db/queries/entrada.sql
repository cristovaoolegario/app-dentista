-- name: SetUser :exec
select set_config('app.user_id', @user_id::text, true);

-- name: RequestLink :one
select auth_request_link(@email::text, @token_hash::bytea)::boolean as allowed;

-- name: Login :one
select l::uuid as user_id from auth_login(@token_hash::bytea, @session_hash::bytea) l;

-- name: SessionUser :one
select s::uuid as user_id from auth_session_user(@session_hash::bytea) s;

-- name: Logout :exec
select auth_logout(@session_hash::bytea);

-- name: Me :one
select email, name, cro from users where id = cur_user();

-- name: MyClinic :one
select name, phone, weekdays, opens, closes, lunch_from, lunch_to, address, city from clinics where id = cur_clinic();

-- name: SaveClinic :exec
select save_clinic(@person::text, @cro::text, @name::text, @phone::text, @weekdays::int[],
  @opens::smallint, @closes::smallint, sqlc.narg(lunch_from)::smallint, sqlc.narg(lunch_to)::smallint, @address::text, @city::text);
