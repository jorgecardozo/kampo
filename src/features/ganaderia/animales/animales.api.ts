import { supabase } from 'lib/supabase'
import { getCampoActual } from 'lib/campoActual'
import { type Page } from '@features/shared/lib/pagination'
import type { Animal } from '../shared/types'
import { CATEGORIAS_PRENEZ, pesoEstimado } from '../shared/constants'
import { removeAllFotos } from './fotos.api'

// Filtro por caravana. "Sin" incluye las vacías y los códigos automáticos
// V-### que se asignan al crear un animal sin caravana (ver nextAutoCaravana).
export type FiltroCaravana = 'con' | 'sin'

// Filtro por registro en APROVIS.
export type FiltroAprovis = 'si' | 'no'

// Filtro por preñez. "No" trae solo vacas/vaquillonas no preñadas.
export type FiltroPrenez = 'si' | 'no'
const AUTO_CARAVANA_REGEX = '^V-[0-9]+$'

// Valor especial para filtrar los animales SIN dueño asignado.
export const SIN_DUENO = '__sin_dueno__'

export type AnimalesFilters = {
  search?: string
  categoria?: string
  sexo?: string
  estado?: string
  notaEdad?: string
  caravana?: FiltroCaravana
  aprovis?: FiltroAprovis
  prenez?: FiltroPrenez
  dueno?: string
  dateFrom?: string
  dateTo?: string
}

// ----- Mapeo fila Postgres (snake_case) <-> Animal (camelCase) ---------------
type Row = Record<string, any>

const toAnimal = (r: Row): Animal => ({
  id: r.id,
  caravana: r.caravana,
  nombre: r.nombre ?? undefined,
  categoria: r.categoria,
  raza: r.raza,
  sexo: r.sexo,
  fechaNacimiento: r.fecha_nacimiento ?? '',
  pesoKg: Number(r.peso_kg ?? 0),
  color: r.color ?? '',
  potrero: r.potrero ?? '',
  dueno: r.dueno ?? '',
  estado: r.estado,
  fechaIngreso: r.fecha_ingreso ?? '',
  notaEdad: r.nota_edad ?? undefined,
  observaciones: r.observaciones ?? undefined,
  registradaAprovis: !!r.registrada_aprovis,
  prenada: !!r.prenada,
  fotos: r.fotos ?? [],
  updatedAt: r.updated_at ?? r.created_at ?? undefined,
})

const toRow = (a: Partial<Animal>): Row => {
  const r: Row = {}
  if (a.caravana !== undefined) r.caravana = a.caravana?.trim() ? a.caravana.trim() : null
  if (a.nombre !== undefined) r.nombre = a.nombre || null
  if (a.categoria !== undefined) r.categoria = a.categoria
  if (a.raza !== undefined) r.raza = a.raza
  if (a.sexo !== undefined) r.sexo = a.sexo
  if (a.fechaNacimiento !== undefined) r.fecha_nacimiento = a.fechaNacimiento || null
  if (a.pesoKg !== undefined) r.peso_kg = Number(a.pesoKg) || 0
  if (a.color !== undefined) r.color = a.color
  if (a.potrero !== undefined) r.potrero = a.potrero
  if (a.dueno !== undefined) r.dueno = a.dueno
  if (a.estado !== undefined) r.estado = a.estado
  if (a.fechaIngreso !== undefined) r.fecha_ingreso = a.fechaIngreso || null
  if (a.notaEdad !== undefined) r.nota_edad = a.notaEdad || null
  if (a.observaciones !== undefined) r.observaciones = a.observaciones || null
  if (a.registradaAprovis !== undefined) r.registrada_aprovis = !!a.registradaAprovis
  if (a.prenada !== undefined) r.prenada = !!a.prenada
  return r
}

// Aplica los filtros comunes sobre un query builder de supabase.
const applyFilters = (q: any, f: AnimalesFilters) => {
  const campo = getCampoActual()
  if (campo) q = q.eq('campo_id', campo)
  if (f.search) {
    const s = f.search.replace(/[%,]/g, '')
    q = q.or(`caravana.ilike.%${s}%,raza.ilike.%${s}%,nombre.ilike.%${s}%`)
  }
  if (f.categoria) q = q.eq('categoria', f.categoria)
  if (f.sexo) q = q.eq('sexo', f.sexo)
  if (f.estado) q = q.eq('estado', f.estado)
  if (f.notaEdad === 'Sin nota') q = q.is('nota_edad', null)
  else if (f.notaEdad) q = q.eq('nota_edad', f.notaEdad)
  if (f.caravana === 'sin') {
    q = q.or(`caravana.is.null,caravana.eq.,caravana.imatch.${AUTO_CARAVANA_REGEX}`)
  } else if (f.caravana === 'con') {
    q = q.not('caravana', 'is', null).neq('caravana', '').not('caravana', 'imatch', AUTO_CARAVANA_REGEX)
  }
  if (f.aprovis) q = q.eq('registrada_aprovis', f.aprovis === 'si')
  if (f.prenez === 'si') q = q.eq('prenada', true)
  else if (f.prenez === 'no') q = q.eq('prenada', false).in('categoria', CATEGORIAS_PRENEZ)
  if (f.dueno === SIN_DUENO) q = q.or('dueno.is.null,dueno.eq.')
  else if (f.dueno) q = q.eq('dueno', f.dueno)
  if (f.dateFrom) q = q.gte('fecha_ingreso', f.dateFrom)
  if (f.dateTo) q = q.lte('fecha_ingreso', f.dateTo)
  return q
}

export const fetchAnimales = async (f: AnimalesFilters = {}): Promise<Animal[]> => {
  let q = supabase.from('animales').select('*').is('deleted_at', null).order('caravana', { ascending: true })
  q = applyFilters(q, f)
  const { data, error } = await q
  if (error) throw error
  return (data ?? []).map(toAnimal)
}

// Trae TODOS los animales que cumplen los filtros (para reportes/impresión).
// Supabase devuelve como máximo 1000 filas por consulta, así que se pide por bloques.
const BLOQUE = 1000
export const fetchAllAnimales = async (f: AnimalesFilters = {}): Promise<Animal[]> => {
  const all: Animal[] = []
  for (let from = 0; ; from += BLOQUE) {
    let q = supabase
      .from('animales')
      .select('*')
      .is('deleted_at', null)
      .order('caravana', { ascending: true })
      .order('id', { ascending: true })
      .range(from, from + BLOQUE - 1)
    q = applyFilters(q, f)
    const { data, error } = await q
    if (error) throw error
    all.push(...(data ?? []).map(toAnimal))
    if (!data || data.length < BLOQUE) return all
  }
}

export const fetchAnimalesPage = async (
  f: AnimalesFilters,
  page: number,
  pageSize: number
): Promise<Page<Animal>> => {
  const from = (page - 1) * pageSize
  const to = from + pageSize - 1
  let q = supabase
    .from('animales')
    .select('*', { count: 'exact' })
    .is('deleted_at', null)
    .order('caravana', { ascending: true })
    .range(from, to)
  q = applyFilters(q, f)
  const { data, error, count } = await q
  if (error) throw error
  return { data: (data ?? []).map(toAnimal), total: count ?? 0 }
}

// Papelera: animales archivados (deleted_at no nulo), más recientes primero.
export const fetchAnimalesArchivedPage = async (
  f: AnimalesFilters,
  page: number,
  pageSize: number
): Promise<Page<Animal>> => {
  const from = (page - 1) * pageSize
  const to = from + pageSize - 1
  let q = supabase
    .from('animales')
    .select('*', { count: 'exact' })
    .not('deleted_at', 'is', null)
    .order('deleted_at', { ascending: false })
    .range(from, to)
  q = applyFilters(q, f)
  const { data, error, count } = await q
  if (error) throw error
  return { data: (data ?? []).map(toAnimal), total: count ?? 0 }
}

// Próximo código automático "V-###" (mira todas las caravanas con ese patrón,
// incluidas las archivadas, para no repetir números).
const nextAutoCaravana = async (): Promise<string> => {
  const { data } = await supabase.from('animales').select('caravana').ilike('caravana', 'V-%')
  let max = 0
  for (const r of data ?? []) {
    const m = /^V-(\d+)$/.exec((r as any).caravana ?? '')
    if (m) max = Math.max(max, parseInt(m[1], 10))
  }
  return `V-${String(max + 1).padStart(3, '0')}`
}

export const createAnimal = async (data: Omit<Animal, 'id'>): Promise<Animal> => {
  const row = toRow(data)
  // Sin caravana → se asigna un código correlativo automático (V-001, V-002…).
  if (!row.caravana) row.caravana = await nextAutoCaravana()
  // Sin peso → se estima según la categoría, así el capital (peso × precio/kg) no
  // queda en 0 hasta pesarlo. Después se edita con el peso real.
  if (!row.peso_kg) row.peso_kg = pesoEstimado(data.categoria)
  const campo = getCampoActual()
  if (campo) row.campo_id = campo
  const { data: created, error } = await supabase.from('animales').insert(row).select().single()
  if (error) throw error
  return toAnimal(created)
}

export const updateAnimal = async (id: string, data: Partial<Animal>): Promise<Animal> => {
  const { data: row, error } = await supabase
    .from('animales')
    .update(toRow(data))
    .eq('id', id)
    .select()
    .single()
  if (error) throw error
  return toAnimal(row)
}

// Soft delete: marca deleted_at. El registro sale de las listas pero sigue
// existiendo (las relaciones se mantienen) y se puede restaurar.
export const archiveAnimal = async (id: string): Promise<void> => {
  const { error } = await supabase
    .from('animales')
    .update({ deleted_at: new Date().toISOString() })
    .eq('id', id)
  if (error) throw error
}

export const restoreAnimal = async (id: string): Promise<void> => {
  const { error } = await supabase.from('animales').update({ deleted_at: null }).eq('id', id)
  if (error) throw error
}

// Borrado físico definitivo (solo desde la Papelera, con confirmación).
export const purgeAnimal = async (id: string): Promise<void> => {
  const { data: row } = await supabase.from('animales').select('fotos').eq('id', id).maybeSingle()
  const { error } = await supabase.from('animales').delete().eq('id', id)
  if (error) throw error
  // Sus fotos en Storage (si falla, quedan huérfanas pero no rompe el borrado).
  await removeAllFotos((row as any)?.fotos ?? []).catch(() => {})
}
