-- ============================================================
--  Campo Management — Migración: historial de cambios de animales
--  Ejecutar en: Supabase → SQL Editor → New query → Run
--  (Si sale el aviso de RLS, elegí "Run without RLS": este script crea las políticas.)
--
--  Agrega:
--   1) animales.updated_at → fecha de la última edición (los existentes arrancan
--      con su fecha de alta).
--   2) Tabla animales_historial: una fila por alta / edición, con quién la hizo
--      y qué campos cambiaron: cambios = { campo: { antes, despues } }.
--   3) Trigger en animales que registra todo cambio, venga de donde venga
--      (formulario, ventas, archivar/restaurar, fotos…).
--   4) RLS: el historial se ve si podés ver la cuenta; nadie lo edita a mano
--      (solo lo escribe el trigger).
--  Es idempotente: se puede correr varias veces sin problema.
-- ============================================================

-- 1) Fecha de última edición ---------------------------------------------------
alter table animales add column if not exists updated_at timestamptz;
update animales set updated_at = coalesce(created_at, now()) where updated_at is null;
alter table animales alter column updated_at set default now();

-- 2) Tabla de historial --------------------------------------------------------
create table if not exists animales_historial (
  id         uuid primary key default gen_random_uuid(),
  cuenta_id  uuid references cuentas(id) on delete cascade,
  animal_id  uuid not null references animales(id) on delete cascade,
  accion     text not null,                 -- 'alta' | 'edicion'
  cambios    jsonb not null default '{}',   -- { campo: { antes, despues } }
  usuario    text,                          -- email de quien hizo el cambio
  created_at timestamptz not null default now()
);
create index if not exists idx_animales_historial_animal
  on animales_historial (animal_id, created_at desc);

-- 3) Trigger -------------------------------------------------------------------
--    BEFORE UPDATE: calcula el diff, sella updated_at y registra la edición.
--    AFTER INSERT : registra el alta (después de set_tenant, ya con cuenta_id).
create or replace function public.log_animal_cambios() returns trigger
  language plpgsql security definer set search_path = public as
$$
declare
  v_old jsonb;
  v_new jsonb;
  v_cambios jsonb := '{}'::jsonb;
  k text;
begin
  if TG_OP = 'INSERT' then
    insert into animales_historial (cuenta_id, animal_id, accion, usuario)
    values (NEW.cuenta_id, NEW.id, 'alta', public.auth_email());
    return NEW;
  end if;

  -- Columnas técnicas que no cuentan como "edición".
  v_old := to_jsonb(OLD) - array['updated_at', 'created_at', 'cuenta_id'];
  v_new := to_jsonb(NEW) - array['updated_at', 'created_at', 'cuenta_id'];
  for k in select jsonb_object_keys(v_new) loop
    if (v_new -> k) is distinct from (v_old -> k) then
      v_cambios := v_cambios || jsonb_build_object(
        k, jsonb_build_object('antes', v_old -> k, 'despues', v_new -> k));
    end if;
  end loop;

  if v_cambios <> '{}'::jsonb then
    NEW.updated_at := now();
    insert into animales_historial (cuenta_id, animal_id, accion, cambios, usuario)
    values (NEW.cuenta_id, NEW.id, 'edicion', v_cambios, public.auth_email());
  end if;
  return NEW;
end
$$;

drop trigger if exists trg_log_animal_upd on animales;
create trigger trg_log_animal_upd before update on animales
  for each row execute function public.log_animal_cambios();

drop trigger if exists trg_log_animal_ins on animales;
create trigger trg_log_animal_ins after insert on animales
  for each row execute function public.log_animal_cambios();

-- 4) RLS: solo lectura para la cuenta ------------------------------------------
alter table animales_historial enable row level security;
drop policy if exists "animales_historial_sel" on animales_historial;
create policy "animales_historial_sel" on animales_historial for select to authenticated
  using (public.puede_ver_cuenta(cuenta_id));
