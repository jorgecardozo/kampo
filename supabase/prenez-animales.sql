-- ============================================================
--  Campo Management — Migración: preñez de vacas
--  Ejecutar en: Supabase → SQL Editor → New query → Run
--
--  Agrega animales.prenada: si la vaca / vaquillona está preñada.
--  Los existentes arrancan como "no preñada".
--  El trigger de historial (historial-animales.sql) registra solo sus cambios.
--  Es idempotente: se puede correr varias veces sin problema.
-- ============================================================

alter table animales add column if not exists prenada boolean not null default false;
