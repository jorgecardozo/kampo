-- ============================================================
--  Campo Management — Migración: precio de la venta de ganado
--  Ejecutar en: Supabase → SQL Editor → New query → Run
--
--  El precio es de la venta (lo pactado ese día), no del animal. Se guarda
--  cómo se fijó, para poder editar la venta después:
--   - precio_modo:     'kilo' | 'cabeza' | 'total'
--   - pesaje_modo:     'tropa' (balanza de toda la tropa, se divide) | 'individual'
--   - precio_valor:    $/kg, $ por cabeza o total de la liquidación
--   - peso_balanza_kg: kilos de balanza de la tropa
--   - desbaste_pct:    % de kilos que se descuentan
--   - comision_pct:    % que se descuenta del total
--   - monto_bruto:     total antes de comisión (monto = lo que se cobra)
--  Las ventas anteriores quedan con precio_modo null (precio por animal).
--  Es idempotente: se puede correr varias veces sin problema.
-- ============================================================

alter table ventas add column if not exists precio_modo text;
alter table ventas add column if not exists pesaje_modo text;
alter table ventas add column if not exists precio_valor numeric;
alter table ventas add column if not exists peso_balanza_kg numeric;
alter table ventas add column if not exists desbaste_pct numeric not null default 0;
alter table ventas add column if not exists comision_pct numeric not null default 0;
alter table ventas add column if not exists monto_bruto numeric;
