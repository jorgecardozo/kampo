import { supabase } from 'lib/supabase'

// Fotos de animales en Supabase Storage (bucket privado, ver supabase/fotos-animales.sql).
// Cada foto se guarda en dos tamaños: <animal>/<uuid>.jpg y <animal>/<uuid>_thumb.jpg.
// En animales.fotos se guarda solo la ruta de la foto grande; la miniatura se deriva.

export const BUCKET = 'animales-fotos'
export const MAX_FOTOS = 6
const FULL_MAX_PX = 1600
const THUMB_MAX_PX = 240
const SIGNED_URL_TTL = 60 * 60 // 1 hora

export const thumbPath = (path: string) => path.replace(/\.jpg$/, '_thumb.jpg')

// Achica la imagen (lado mayor ≤ maxPx) y la convierte a JPEG. Una foto de
// celular de ~5 MB queda en ~300 KB. Respeta la orientación EXIF (fotos de celular giradas).
const resizeToJpeg = async (file: File, maxPx: number, quality: number): Promise<Blob> => {
  // createImageBitmap aplica la orientación EXIF por defecto (imageOrientation: 'from-image').
  const bitmap = await createImageBitmap(file)
  const scale = Math.min(1, maxPx / Math.max(bitmap.width, bitmap.height))
  const w = Math.round(bitmap.width * scale)
  const h = Math.round(bitmap.height * scale)
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('canvas no disponible')
  ctx.drawImage(bitmap, 0, 0, w, h)
  bitmap.close()
  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('no se pudo comprimir'))), 'image/jpeg', quality)
  )
}

const upload = async (path: string, blob: Blob) => {
  const { error } = await supabase.storage.from(BUCKET).upload(path, blob, {
    contentType: 'image/jpeg',
    upsert: false,
  })
  if (error) throw error
}

const saveFotos = async (animalId: string, fotos: string[]) => {
  const { error } = await supabase.from('animales').update({ fotos }).eq('id', animalId)
  if (error) throw error
}

// Sube las fotos (grande + miniatura) y las agrega al final de la lista del animal.
// Devuelve la lista nueva de rutas.
export const uploadFotos = async (animalId: string, files: File[], actuales: string[]): Promise<string[]> => {
  const libres = MAX_FOTOS - actuales.length
  const nuevas: string[] = []
  for (const file of files.slice(0, Math.max(0, libres))) {
    const [full, thumb] = await Promise.all([
      resizeToJpeg(file, FULL_MAX_PX, 0.8),
      resizeToJpeg(file, THUMB_MAX_PX, 0.7),
    ])
    const path = `${animalId}/${crypto.randomUUID()}.jpg`
    await upload(path, full)
    await upload(thumbPath(path), thumb)
    nuevas.push(path)
  }
  const fotos = [...actuales, ...nuevas]
  await saveFotos(animalId, fotos)
  return fotos
}

// Quita una foto de la lista del animal y borra sus archivos.
export const removeFoto = async (animalId: string, path: string, actuales: string[]): Promise<string[]> => {
  const fotos = actuales.filter((p) => p !== path)
  await saveFotos(animalId, fotos)
  await supabase.storage.from(BUCKET).remove([path, thumbPath(path)])
  return fotos
}

// Borra todos los archivos de un animal (al eliminarlo definitivamente).
export const removeAllFotos = async (fotos: string[]) => {
  if (!fotos.length) return
  await supabase.storage.from(BUCKET).remove(fotos.flatMap((p) => [p, thumbPath(p)]))
}

// Links temporales (bucket privado) para un conjunto de rutas → { ruta: url }.
export const signFotoUrls = async (paths: string[]): Promise<Record<string, string>> => {
  if (!paths.length) return {}
  const { data, error } = await supabase.storage.from(BUCKET).createSignedUrls(paths, SIGNED_URL_TTL)
  if (error) throw error
  const out: Record<string, string> = {}
  for (const d of data ?? []) if (d.path && d.signedUrl) out[d.path] = d.signedUrl
  return out
}
