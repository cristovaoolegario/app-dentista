-- name: Treatments :many
select * from treatments where patient_id = @patient_id and not removed order by created_at, tooth, kind;

-- name: FirstDay :many
-- O que se anotou no primeiro dia, como ficou no fim dele: se mudou depois,
-- vale a linha que o registro guardou antes da primeira mudança.
select t.found_on, coalesce(
         (select l.before from patient_log l
           where l.item = t.id and l.before is not null and (l.at at time zone 'America/Sao_Paulo')::date > t.found_on
           order by l.id limit 1), to_jsonb(t))::jsonb as mark
  from treatments t
 where t.patient_id = @patient_id and not t.removed
   and t.found_on = (select min(f.found_on) from treatments f where f.patient_id = @patient_id and not f.removed)
 order by t.created_at, t.tooth, t.kind;

-- name: AddTreatment :exec
insert into treatments (patient_id, kind, tooth, faces, material, state, done_on, sessions, planned, started_on)
values (@patient_id, @kind, @tooth, @faces, @material, @state, @done_on, @sessions, @planned, @started_on)
on conflict (patient_id, kind, tooth) where not removed and kind in ('ausente', 'nasceu') do nothing;

-- name: ChangeTreatment :execrows
-- Quem já estava feito ou começado guarda a data que tinha.
update treatments
   set kind = @kind, tooth = @tooth, faces = @faces, material = @material, state = @state, sessions = @sessions, planned = @planned,
       done_on = case when @state = 'feito' then coalesce(done_on, @day::date) end,
       started_on = case when @sessions::smallint > 0 then coalesce(started_on, @day::date) end,
       removed = @removed
 where id = @id and patient_id = @patient_id and not removed and (kind = 'outro') = (@kind = 'outro');

-- name: Visits :many
select * from visits where patient_id = @patient_id order by day desc, created_at desc;

-- name: Visit :one
select * from visits where id = @id and patient_id = @patient_id;

-- name: Corrections :many
select * from visit_corrections where patient_id = @patient_id order by created_at;

-- name: CreateVisit :execrows
insert into visits (id, patient_id, day, body, changes) values (@id, @patient_id, @day, @body, @changes) on conflict (id) do nothing;

-- name: CorrectVisit :exec
insert into visit_corrections (id, visit_id, patient_id, body) values (@id, @visit_id, @patient_id, @body) on conflict (id) do nothing;

-- name: Recalls :many
select r.*, v.day as agreed_on from recalls r left join visits v on v.id = r.visit_id
 where r.patient_id = @patient_id and r.closed_on is null order by r.due, r.created_at;

-- name: CreateRecall :exec
insert into recalls (patient_id, visit_id, reason, due) values (@patient_id, @visit_id, @reason, @due);

-- name: CloseRecall :exec
update recalls set closed_on = today() where id = @id and patient_id = @patient_id and closed_on is null;

-- name: CloseSameRecall :exec
-- Combinar de novo a mesma coisa substitui o que estava combinado.
update recalls set closed_on = today()
 where patient_id = @patient_id and closed_on is null and why = '' and lower(reason) = lower(@reason::text);
