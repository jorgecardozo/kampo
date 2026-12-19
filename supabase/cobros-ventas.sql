-- ============================================================
--  Campo Management — Migración: cobros de las ventas (cuotas)
--  Ejecutar en: Supabase → SQL Editor → New query → Run
--  (Si sale el aviso de RLS, elegí "Run without RLS": este script crea las políticas.)
--
--  Una venta se puede cobrar en cuotas (ej: 30% a 15 días y el resto a 30).
--  Cada cuota guarda su % del total (así, si después se corrige el desbaste o
--  la comisión, el monto se recalcula), su vencimiento y si ya se cobró.
--  Una venta sin cuotas es de contado.
--  Es idempotente: se puede correr varias veces sin problema.
-- ============================================================

create table if not exists venta_cobros (
  id           uuid primary key default gen_random_uuid(),
  cuenta_id    uuid references cuentas(id) on delete cascade,
  venta_id     uuid not null references ventas(id) on delete cascade,
  orden        int  not null default 1,
  porcentaje   numeric not null default 0,   -- % del total a cobrar
  monto        numeric not null default 0,   -- porcentaje × total (al guardar)
  vencimiento  date not null,
  cobrado      boolean not null default false,
  fecha_cobro  date,
  created_at   timestamptz not null default now()
);
create index if not exists idx_venta_cobros_venta on venta_cobros (venta_id, orden);
create index if not exists idx_venta_cobros_pend  on venta_cobros (cuenta_id, cobrado, vencimiento);

-- La cuota toma la cuenta de su venta.
create or replace function public.set_tenant_cobro() returns trigger
  language plpgsql security definer set search_path = public as
$$
begin
  if NEW.cuenta_id is null then
    select cuenta_id into NEW.cuenta_id from ventas where id = NEW.venta_id;
  end if;
  return NEW;
end
$$;
drop trigger if exists trg_set_tenant on venta_cobros;
create trigger trg_set_tenant before insert on venta_cobros
  for each row execute function public.set_tenant_cobro();

-- RLS: igual que el resto de las tablas de la cuenta.
alter table venta_cobros enable row level security;
drop policy if exists "venta_cobros_sel" on venta_cobros;
drop policy if exists "venta_cobros_ins" on venta_cobros;
drop policy if exists "venta_cobros_upd" on venta_cobros;
drop policy if exists "venta_cobros_del" on venta_cobros;
create policy "venta_cobros_sel" on venta_cobros for select to authenticated
  using (public.puede_ver_cuenta(cuenta_id));
create policy "venta_cobros_ins" on venta_cobros for insert to authenticated
  with check (public.puede_editar_cuenta(cuenta_id));
create policy "venta_cobros_upd" on venta_cobros for update to authenticated
  using (public.puede_editar_cuenta(cuenta_id)) with check (public.puede_editar_cuenta(cuenta_id));
create policy "venta_cobros_del" on venta_cobros for delete to authenticated
  using (public.puede_editar_cuenta(cuenta_id));
