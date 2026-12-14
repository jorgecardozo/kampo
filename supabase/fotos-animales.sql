-- ============================================================
--  Campo Management — Migración: fotos de animales
--  Ejecutar en: Supabase → SQL Editor → New query → Run
--  (Si sale el aviso de RLS, elegí "Run without RLS": este script crea las políticas.)
--
--  Agrega:
--   1) Columna animales.fotos (rutas en Storage, la primera es la portada).
--   2) Bucket PRIVADO "animales-fotos" (máx. 5 MB por archivo, solo imágenes).
--      Rutas: <animal_id>/<uuid>.jpg (foto) y <animal_id>/<uuid>_thumb.jpg (miniatura).
--   3) Políticas: ver las fotos si podés ver la cuenta del animal; subir/borrar
--      si podés editarla (Admin / Encargado / Editor). Reusa las funciones de
--      rls-fase2 / setup-produccion (puede_ver_cuenta / puede_editar_cuenta).
--  Es idempotente: se puede correr varias veces sin problema.
-- ============================================================

-- 1) Columna fotos -------------------------------------------------------------
alter table animales add column if not exists fotos text[] not null default '{}';

-- 2) Bucket privado -----------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('animales-fotos', 'animales-fotos', false, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- 3) Funciones de ayuda: permisos sobre el animal dueño de la carpeta ---------
--    (security definer para leer animales sin chocar con su propia RLS)
create or replace function public.puede_ver_animal(aid text) returns boolean
  language sql stable security definer set search_path = public as
$$ select exists (
     select 1 from animales a
     where a.id::text = aid and public.puede_ver_cuenta(a.cuenta_id)) $$;

create or replace function public.puede_editar_animal(aid text) returns boolean
  language sql stable security definer set search_path = public as
$$ select exists (
     select 1 from animales a
     where a.id::text = aid and public.puede_editar_cuenta(a.cuenta_id)) $$;

-- 4) Políticas sobre storage.objects (solo para este bucket) ------------------
drop policy if exists "animales_fotos_sel" on storage.objects;
drop policy if exists "animales_fotos_ins" on storage.objects;
drop policy if exists "animales_fotos_upd" on storage.objects;
drop policy if exists "animales_fotos_del" on storage.objects;

create policy "animales_fotos_sel" on storage.objects for select to authenticated
  using (bucket_id = 'animales-fotos' and public.puede_ver_animal((storage.foldername(name))[1]));

create policy "animales_fotos_ins" on storage.objects for insert to authenticated
  with check (bucket_id = 'animales-fotos' and public.puede_editar_animal((storage.foldername(name))[1]));

create policy "animales_fotos_upd" on storage.objects for update to authenticated
  using (bucket_id = 'animales-fotos' and public.puede_editar_animal((storage.foldername(name))[1]))
  with check (bucket_id = 'animales-fotos' and public.puede_editar_animal((storage.foldername(name))[1]));

create policy "animales_fotos_del" on storage.objects for delete to authenticated
  using (bucket_id = 'animales-fotos' and public.puede_editar_animal((storage.foldername(name))[1]));
