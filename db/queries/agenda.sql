-- name: LockAgenda :exec
-- Um de cada vez a marcar no mesmo consultório: entre conferir e guardar, ninguém ocupa o horário.
select pg_advisory_xact_lock(hashtextextended(cur_clinic()::text, 1));

-- name: Clash :one
select exists (select 1 from appointments
 where day = @day and id <> @id and state not in ('faltou', 'desmarcado')
   and start < @start::int + @minutes::int and start + minutes > @start::int);

-- name: Appointment :one
select * from appointments where id = @id;

-- name: Appointments :many
select * from appointments where day between @first and @last and state <> 'desmarcado' order by day, start;

-- name: Booked :many
-- O que ocupa a agenda de um dia em diante, e o que lá se vai tratar.
select day, start, minutes, treatment_id from appointments
 where day >= @day and state not in ('faltou', 'desmarcado') order by day, start;

-- name: BookedRecalls :many
select * from appointments
 where day >= @day and recalled and visit_id is null and state not in ('faltou', 'desmarcado') order by day, start;

-- name: Unregistered :many
-- Horários que já passaram e ainda não têm atendimento, do mais recente para o mais antigo.
select * from appointments
 where (day between @first and @day::date - 1 or (day = @day and start + minutes <= @now::int))
   and visit_id is null and state not in ('faltou', 'desmarcado') order by day desc, start desc;

-- name: SaturdayInUse :one
select exists (select 1 from appointments where day >= @day and extract(isodow from day) = 6 and state <> 'desmarcado');

-- name: UpcomingOf :many
select * from appointments
 where patient_id = @patient_id and day >= @day and visit_id is null and state not in ('faltou', 'desmarcado') order by day, start;

-- name: CreateAppointment :execrows
insert into appointments (id, patient_id, day, start, minutes, what, treatment_id, recalled)
values (@id, @patient_id, @day, @start, @minutes, @what,
        (select t.id from treatments t where t.id = @treatment_id and t.patient_id = @patient_id and not t.removed), @recalled)
on conflict (id) do nothing;

-- name: MoveAppointment :exec
update appointments set day = @day, start = @start, minutes = @minutes, state = 'marcado' where id = @id;

-- name: SetAppointment :exec
update appointments set state = @state, cancelled_by = @cancelled_by where id = @id;

-- name: LinkVisit :exec
-- O atendimento é o do horário desse dia. Quem estava como "não veio", afinal veio.
update appointments set visit_id = @visit_id, state = 'chegou' where id = (
  select a.id from appointments a
   where a.patient_id = @patient_id and a.day = @day and a.visit_id is null and a.state <> 'desmarcado'
   order by a.state = 'faltou', a.start limit 1);

-- name: OpenRecalls :many
select r.*, v.day as agreed_on from recalls r left join visits v on v.id = r.visit_id
 where r.closed_on is null order by r.due, r.created_at;

-- name: CountDue :one
select count(*) from recalls where closed_on is null and due <= today();

-- name: RecallAppointment :exec
insert into recalls (patient_id, appointment_id, treatment_id, why, reason, due)
select a.patient_id, a.id, a.treatment_id, @why, a.what, @due from appointments a where a.id = @id;

-- name: CloseMissed :exec
-- Afinal veio, ou mudou de dia.
update recalls set closed_on = today() where appointment_id = @appointment_id and closed_on is null;

-- name: CloseBooked :execrows
-- Marcar resolve o retorno pedido, os de quem não veio ou desmarcou e os que têm o mesmo motivo.
update recalls set closed_on = today()
 where patient_id = @patient_id and closed_on is null and (id = @id or why <> '' or lower(reason) = lower(@what::text));

-- name: CloseVisited :exec
-- Quem foi atendido já não falta. A limpeza feita resolve a limpeza combinada.
update recalls set closed_on = today()
 where patient_id = @patient_id and closed_on is null and ((why <> '' and due <= @day) or (@cleaned::boolean and lower(reason) = 'limpeza'));

-- name: Messaged :execrows
update recalls set messaged_on = today() where id = @id and closed_on is null;

-- name: People :many
select p.id, p.name, p.social_name, p.phone, p.birth, p.guardian, p.kinship, p.allergies, p.conditions,
       v.day as last_day, coalesce(left(v.body, 300), '')::text as last_body
  from patients p
  left join lateral (select day, body from visits where patient_id = p.id order by day desc, created_at desc limit 1) v on true
 where p.id = any(@ids::uuid[]);

-- name: MarksOf :many
select * from treatments where patient_id = any(@ids::uuid[]) and not removed order by created_at, tooth, kind;
