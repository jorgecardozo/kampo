import { supabase } from 'lib/supabase'
import { formatDate } from '@features/shared/lib/format'

// Historial de cambios de un animal. Lo escribe un trigger de la base
// (ver supabase/historial-animales.sql); acá solo se lee.

export type CambioCampo = { antes: unknown; despues: unknown }

export type HistorialEntry = {
  id: string
  accion: 'alta' | 'edicion'
  cambios: Record<string, CambioCampo>
  usuario: string
  fecha: string
}

export const fetchHistorialAnimal = async (animalId: string): Promise<HistorialEntry[]> => {
  const { data, error } = await supabase
    .from('animales_historial')
    .select('*')
    .eq('animal_id', animalId)
    .order('created_at', { ascending: false })
    .limit(50)
  if (error) throw error
  return (data ?? []).map((r: any) => ({
    id: r.id,
    accion: r.accion,
    cambios: r.cambios ?? {},
    usuario: r.usuario ?? '',
    fecha: r.created_at,
  }))
}

// ----- Presentación de los cambios --------------------------------------------

const CAMPOS: Record<string, string> = {
  caravana: 'Caravana',
  nombre: 'Nombre',
  categoria: 'Categoría',
  raza: 'Raza',
  sexo: 'Sexo',
  fecha_nacimiento: 'Fecha de nacimiento',
  peso_kg: 'Peso',
  color: 'Color',
  potrero: 'Potrero',
  dueno: 'Dueño',
  estado: 'Estado',
  fecha_ingreso: 'Fecha de ingreso',
  nota_edad: 'Edad',
  observaciones: 'Observaciones',
  registrada_aprovis: 'APROVIS',
  prenada: 'Preñez',
  fotos: 'Fotos',
  deleted_at: 'Papelera',
  campo_id: 'Campo',
}

// Campos que no se muestran (técnicos).
const OCULTOS = new Set(['id'])

export const labelCampo = (campo: string) => CAMPOS[campo] ?? campo

const vacio = (v: unknown) => v === null || v === undefined || v === ''

// Valor legible de un campo (antes / después).
export const formatValor = (campo: string, v: unknown): string => {
  if (campo === 'fotos') return `${Array.isArray(v) ? v.length : 0} fotos`
  if (campo === 'deleted_at') return vacio(v) ? 'Activo' : 'Archivado'
  if (campo === 'registrada_aprovis') return v === true ? 'Registrada' : 'No registrada'
  if (campo === 'prenada') return v === true ? 'Preñada' : 'No preñada'
  if (vacio(v)) return '—'
  if (campo === 'peso_kg') return `${v} kg`
  if (campo.startsWith('fecha_')) return formatDate(String(v))
  return String(v)
}

export const camposCambiados = (e: HistorialEntry) =>
  Object.keys(e.cambios).filter((c) => !OCULTOS.has(c))

// Resumen de una línea: "Estado, Peso" / "Alta del animal".
export const resumenEntry = (e: HistorialEntry): string => {
  if (e.accion === 'alta') return 'Alta del animal'
  const campos = camposCambiados(e)
  if (campos.length === 1 && campos[0] === 'deleted_at') {
    return vacio(e.cambios.deleted_at?.despues) ? 'Restaurado de la papelera' : 'Archivado'
  }
  return campos.map(labelCampo).join(', ')
}

export const formatFechaHora = (iso: string) =>
  new Intl.DateTimeFormat('es-AR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(iso))
