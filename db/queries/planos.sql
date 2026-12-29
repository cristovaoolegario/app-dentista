-- name: Prices :many
select * from prices where not removed order by position, created_at;

-- name: ChangePrice :execrows
-- O nome só muda no que não tem desenho: os outros são o próprio tratamento.
update prices set cents = @cents, minutes = @minutes, recall = case when kind = 'outro' then '' else @recall::text end,
       name = case when kind = 'outro' then @name::text else name end
 where id = @id and not removed;

-- name: AddPrice :one
insert into prices (kind, name, cents, minutes) values ('outro', @name, @cents, @minutes)
on conflict (clinic_id, lower(name)) where not removed do nothing returning id;

-- name: PriceNamed :one
select exists (select 1 from prices where lower(name) = lower(@name::text) and id <> @id and not removed);

-- name: RemovePrice :execrows
update prices set removed = true where id = @id and kind = 'outro' and not removed;

-- name: RepriceUnsent :exec
-- O paciente ainda não viu estes planos: seguem a tabela.
update plan_items i set cents = @cents
  from plans l, treatments t
 where l.id = i.plan_id and t.id = i.treatment_id and l.state = 'novo' and not i.removed
   and t.kind = @kind and (@kind <> 'outro' or lower(t.name) = lower(@name::text)) and i.cents <> @cents;

-- name: LockPlan :exec
-- Um de cada vez a mudar o plano da mesma pessoa.
select pg_advisory_xact_lock(hashtextextended(@patient_id::uuid::text, 2));

-- name: LivePlans :many
-- De quem tem algo por responder ou por fazer.
select distinct l.patient_id from plans l
 where l.state in ('novo', 'enviado')
    or (l.state = 'aprovado' and exists (select 1 from plan_items i join treatments t on t.id = i.treatment_id
         where i.plan_id = l.id and not i.removed and not t.removed and t.state = 'fazer'));

-- name: PlansOf :many
select * from plans where patient_id = any(@ids::uuid[]) and state <> 'descartado' order by created_at;

-- name: PlanItemsOf :many
select i.plan_id, i.cents, sqlc.embed(t) from plan_items i join treatments t on t.id = i.treatment_id
 where i.patient_id = any(@ids::uuid[]) and not i.removed order by i.position, i.created_at;

-- name: InstallmentsOf :many
select * from installments where patient_id = any(@ids::uuid[]) and not removed order by due, created_at, number;

-- name: BookedTreatments :many
-- O próximo horário de cada tratamento, ou o que passou e ainda não se registrou.
select distinct on (treatment_id) * from appointments
 where patient_id = any(@ids::uuid[]) and treatment_id is not null and day >= @day and visit_id is null
   and state not in ('faltou', 'desmarcado') order by treatment_id, day, start;

-- name: OpenPlan :one
select * from plans where patient_id = @patient_id and state in ('novo', 'enviado');

-- name: CreatePlan :one
insert into plans (patient_id, state, discount, installments, sent_on)
values (@patient_id, @state, @discount, @installments, @sent_on) returning id;

-- name: ChangePlan :exec
update plans set state = @state, discount = @discount, installments = @installments, sent_on = @sent_on, thinking_on = null where id = @id;

-- name: FreeTreatment :one
-- O que está por fazer e não foi aprovado noutro plano, ou o que já estava neste.
select t.id from treatments t
 where t.patient_id = @patient_id and not t.removed
   and case when sqlc.narg(id)::uuid is not null then t.id = sqlc.narg(id)::uuid
       else t.state = 'fazer' and t.kind = @kind and t.tooth is not distinct from sqlc.narg(tooth)::smallint and lower(t.name) = lower(@name::text) end
   and (t.state = 'fazer' or exists (select 1 from plan_items i where i.plan_id = @plan_id and i.treatment_id = t.id and not i.removed))
   and not exists (select 1 from plan_items i join plans l on l.id = i.plan_id
                    where i.treatment_id = t.id and not i.removed and l.state = 'aprovado')
 order by t.created_at limit 1;

-- name: PlanTreatment :one
insert into treatments (patient_id, kind, tooth, faces, name, state, planned)
values (@patient_id, @kind, @tooth, @faces, @name, 'fazer', @planned) returning id;

-- name: PutPlanItem :exec
insert into plan_items (plan_id, patient_id, treatment_id, cents, position, drew)
values (@plan_id, @patient_id, @treatment_id, @cents, @position, @drew)
on conflict (plan_id, treatment_id) do update set cents = excluded.cents, position = excluded.position, removed = false;

-- name: DropPlanItems :exec
update plan_items set removed = true where plan_id = @plan_id and not removed and treatment_id <> all(@keep::uuid[]);

-- name: EraseDrawn :exec
-- A marca que nasceu com o plano sai com ele, se ninguém lhe tocou.
update treatments t set removed = true
  from plan_items i
 where i.plan_id = @plan_id and i.removed and i.drew and t.id = i.treatment_id and not t.removed and t.state = 'fazer' and t.sessions = 0
   and not exists (select 1 from appointments a where a.treatment_id = t.id);

-- name: DropErased :exec
-- Quem tira uma marca do odontograma tira-a do plano que ainda não foi aprovado.
update plan_items i set removed = true
  from plans l, treatments t
 where i.patient_id = @patient_id and l.id = i.plan_id and t.id = i.treatment_id
   and not i.removed and t.removed and l.state in ('novo', 'enviado');

-- name: CloseEmptyPlan :exec
update plans l set state = 'descartado'
 where l.patient_id = @patient_id and l.state in ('novo', 'enviado')
   and not exists (select 1 from plan_items i where i.plan_id = l.id and not i.removed);

-- name: PlanSum :one
select coalesce(sum(cents), 0)::bigint from plan_items where plan_id = @plan_id and not removed;

-- name: AnswerPlan :exec
update plans set state = @state, discount = @discount, installments = @installments, sent_on = coalesce(sent_on, today()),
       thinking_on = @thinking_on, approved_on = @approved_on, declined_on = @declined_on
 where id = @id;

-- name: AddInstallment :exec
-- Um mês depois de 31 de janeiro é o último dia de fevereiro.
insert into installments (plan_id, patient_id, number, cents, due)
values (@plan_id, @patient_id, @number::smallint, @cents, (today() + make_interval(months => @number::smallint::int))::date);

-- name: LastApproved :one
select * from plans where patient_id = @patient_id and state = 'aprovado' order by approved_on desc, created_at desc limit 1;

-- name: ReopenPlan :exec
update plans set state = 'enviado', approved_on = null where id = @id;

-- name: RemoveInstallments :exec
update installments set removed = true where plan_id = @plan_id and not removed;

-- name: SetDone :execrows
-- Só o que está num plano desta pessoa.
update treatments t
   set state = case when @done::boolean then 'feito' else 'fazer' end, done_on = case when @done::boolean then coalesce(t.done_on, today()) end
 where t.id = @id and t.patient_id = @patient_id and not t.removed and (t.state <> 'fazer') <> @done::boolean
   and exists (select 1 from plan_items i where i.treatment_id = t.id and not i.removed);

-- name: EraseUnwanted :exec
-- O que o plano recusado trouxe e não está em dente nenhum só se podia tirar por aqui.
update treatments t set removed = true
  from plan_items i
 where i.plan_id = @plan_id and i.drew and not i.removed and t.id = i.treatment_id and t.tooth is null and not t.removed and t.state = 'fazer'
   and t.sessions = 0 and not exists (select 1 from appointments a where a.treatment_id = t.id);

-- name: CountWaiting :one
select count(*) from plans where state = 'enviado';
