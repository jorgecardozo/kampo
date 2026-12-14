-- ============================================================
--  Campo Management — Migración: registro en APROVIS
--  Ejecutar en: Supabase → SQL Editor → New query → Run
--
--  Agrega animales.registrada_aprovis: indica si el animal ya fue registrado
--  en APROVIS. Los existentes arrancan como "no registrada".
--  El trigger de historial (historial-animales.sql) registra solo sus cambios.
--  Es idempotente: se puede correr varias veces sin problema.
-- ============================================================

alter table animales add column if not exists registrada_aprovis boolean not null default false;
