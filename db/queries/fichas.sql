-- name: CountPatients :one
select count(*) from patients;

-- name: SearchPatients :many
-- Todas as palavras têm de aparecer no nome ou no do responsável.
select id, name, social_name, birth, phone, guardian, kinship, allergies, conditions
  from patients
 where not exists (select 1 from unnest(@words::text[]) w
                    where strpos(plain(name || ' ' || social_name || ' ' || guardian), plain(w)) = 0)
   and strpos(phone, @phone::text) > 0
 order by plain(case when social_name = '' then name else social_name end), id;

-- name: RecentPatients :many
-- As últimas dez que esta pessoa criou, abriu ou mudou.
select p.id, p.name, p.social_name, p.birth, p.phone, p.guardian, p.kinship, p.allergies, p.conditions
  from patients p
  join (select patient_id, max(id) as last from patient_log where user_id = cur_user() group by patient_id) l
    on l.patient_id = p.id
 order by l.last desc
 limit 10;

-- name: Patient :one
select * from patients where id = @id;

-- name: OpenPatient :exec
select log_patient_open(@id::uuid);

-- name: CreatePatient :execrows
insert into patients (id, name, social_name, phone, birth, insured, guardian, kinship, allergies, medicines, conditions, notes, health_on, details)
values (@id, @name, @social_name, @phone, @birth, @insured, @guardian, @kinship, @allergies, @medicines, @conditions, @notes, @health_on, @details)
on conflict (id) do nothing;

-- name: UpdatePatient :exec
update patients
   set name = @name, social_name = @social_name, phone = @phone, birth = @birth, insured = @insured,
       guardian = @guardian, kinship = @kinship, allergies = @allergies, medicines = @medicines,
       conditions = @conditions, notes = @notes, health_on = @health_on, details = @details
 where id = @id;
