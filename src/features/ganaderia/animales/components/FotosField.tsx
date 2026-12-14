import { ChangeEvent, useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Camera, Trash2, X } from 'lucide-react'
import { toast } from 'react-toastify'
import { usePermisos } from '@shared/context/PermisosProvider'
import ConfirmDialog from '@features/shared/ui/ConfirmDialog'
import {
  MAX_FOTOS,
  removeFoto,
  signFotoUrls,
  thumbPath,
  uploadFotos,
} from '../fotos.api'

type Props = {
  // Animal ya guardado (edición): las fotos se suben/borran al momento.
  animalId?: string
  fotos?: string[]
  // Alta: todavía no hay id → se guardan las fotos elegidas y se suben al registrar.
  pending: File[]
  onPendingChange: (files: File[]) => void
}

// Sección "Fotos" del formulario de animal: miniaturas, agregar (cámara o
// galería en el celular), borrar y ver en grande.
export const FotosField = ({
  animalId,
  fotos: fotosIniciales = [],
  pending,
  onPendingChange,
}: Props) => {
  const { puedeEditar } = usePermisos()
  const qc = useQueryClient()
  const inputRef = useRef<HTMLInputElement | null>(null)
  const [fotos, setFotos] = useState<string[]>(fotosIniciales)
  const [subiendo, setSubiendo] = useState(false)
  const [aBorrar, setABorrar] = useState<string | null>(null)
  const [borrando, setBorrando] = useState(false)
  const [verUrl, setVerUrl] = useState<string | null>(null)

  // Al cambiar de animal (navegación anterior/siguiente) se resetea la lista.
  const fotosKey = fotosIniciales.join('|')
  useEffect(() => setFotos(fotosIniciales), [animalId, fotosKey]) // eslint-disable-line react-hooks/exhaustive-deps

  // Links temporales de miniaturas y fotos grandes (bucket privado).
  const paths = useMemo(() => fotos.flatMap((p) => [p, thumbPath(p)]), [fotos])
  const { data: urls } = useQuery({
    queryKey: ['ganaderia.animales.fotos', paths],
    queryFn: () => signFotoUrls(paths),
    enabled: paths.length > 0,
    staleTime: 50 * 60 * 1000,
  })

  // Previews locales de las fotos pendientes (alta).
  const previews = useMemo(
    () => pending.map((f) => URL.createObjectURL(f)),
    [pending]
  )
  useEffect(
    () => () => previews.forEach((u) => URL.revokeObjectURL(u)),
    [previews]
  )

  const total = fotos.length + pending.length
  const libres = MAX_FOTOS - total

  const handleFiles = async (e: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []).filter((f) =>
      f.type.startsWith('image/')
    )
    e.target.value = '' // permite volver a elegir el mismo archivo
    if (!files.length) return
    if (files.length > libres) {
      toast.info(
        `Máximo ${MAX_FOTOS} fotos por animal: se agregan ${libres}.`,
        { theme: 'colored' }
      )
    }
    const elegidas = files.slice(0, libres)
    if (!elegidas.length) return

    if (!animalId) {
      onPendingChange([...pending, ...elegidas])
      return
    }
    setSubiendo(true)
    try {
      const nuevas = await uploadFotos(animalId, elegidas, fotos)
      setFotos(nuevas)
      qc.invalidateQueries({ queryKey: ['ganaderia.animales'] })
      toast.success(
        elegidas.length === 1 ? 'Foto agregada' : 'Fotos agregadas',
        { theme: 'colored' }
      )
    } catch {
      toast.error('No se pudo subir la foto', { theme: 'colored' })
    } finally {
      setSubiendo(false)
    }
  }

  const handleBorrar = async () => {
    if (!animalId || !aBorrar) return
    setBorrando(true)
    try {
      setFotos(await removeFoto(animalId, aBorrar, fotos))
      qc.invalidateQueries({ queryKey: ['ganaderia.animales'] })
      toast.success('Foto eliminada', { theme: 'colored' })
      setABorrar(null)
    } catch {
      toast.error('No se pudo eliminar la foto', { theme: 'colored' })
    } finally {
      setBorrando(false)
    }
  }

  const thumbCls =
    'relative h-20 w-20 shrink-0 overflow-hidden rounded-lg border border-gray-200 dark:border-gray-700 bg-gray-100 dark:bg-gray-900'
  const delBtnCls =
    'absolute right-1 top-1 rounded-full bg-black/60 p-1 text-white hover:bg-rose-600'

  return (
    <div className="md:col-span-2 flex flex-col gap-1">
      <span className="text-sm font-medium text-gray-700 dark:text-gray-200">
        Fotos{' '}
        <span className="font-normal text-gray-400">
          ({total}/{MAX_FOTOS})
        </span>
      </span>
      <div className="flex flex-wrap gap-2">
        {fotos.map((p) => (
          <div key={p} className={thumbCls}>
            <button
              type="button"
              className="h-full w-full"
              onClick={() => urls?.[p] && setVerUrl(urls[p])}
              title="Ver foto"
            >
              {urls?.[thumbPath(p)] ? (
                <img
                  src={urls[thumbPath(p)]}
                  alt="Foto del animal"
                  className="h-full w-full object-cover"
                />
              ) : (
                <span className="block h-full w-full animate-pulse bg-gray-200 dark:bg-gray-700" />
              )}
            </button>
            {puedeEditar && (
              <button
                type="button"
                className={delBtnCls}
                onClick={() => setABorrar(p)}
                title="Eliminar foto"
              >
                <Trash2 size={12} />
              </button>
            )}
          </div>
        ))}

        {previews.map((u, i) => (
          <div key={u} className={thumbCls}>
            <img
              src={u}
              alt="Foto a subir"
              className="h-full w-full object-cover"
            />
            <button
              type="button"
              className={delBtnCls}
              onClick={() => onPendingChange(pending.filter((_, j) => j !== i))}
              title="Quitar"
            >
              <X size={12} />
            </button>
          </div>
        ))}

        {puedeEditar && libres > 0 && (
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            disabled={subiendo}
            className="flex h-20 w-20 shrink-0 flex-col items-center justify-center gap-1 rounded-lg border-2 border-dashed border-gray-300 dark:border-gray-600 text-xs text-gray-500 hover:border-main-500 hover:text-main-600 disabled:opacity-60"
          >
            <Camera size={20} />
            {subiendo ? 'Subiendo…' : 'Agregar'}
          </button>
        )}
        {total === 0 && !puedeEditar && (
          <span className="text-sm text-gray-400">Sin fotos</span>
        )}
      </div>
      {!animalId && pending.length > 0 && (
        <p className="text-xs text-gray-500 dark:text-gray-400">
          Las fotos se suben al registrar el animal.
        </p>
      )}

      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        multiple
        hidden
        onChange={handleFiles}
      />

      {/* Foto en grande y confirmación: en <body>, porque el Drawer tiene transform
          y un position:fixed adentro quedaría encerrado en el panel. */}
      {verUrl &&
        createPortal(
          <div
            className="fixed inset-0 z-[10000] flex items-center justify-center bg-black/80 p-4"
            onClick={() => setVerUrl(null)}
          >
            <img
              src={verUrl}
              alt="Foto del animal"
              className="max-h-full max-w-full rounded-lg object-contain"
            />
            <button
              type="button"
              className="absolute right-4 top-4 rounded-full bg-white/20 p-2 text-white hover:bg-white/30"
              onClick={() => setVerUrl(null)}
              title="Cerrar"
            >
              <X size={20} />
            </button>
          </div>,
          document.body
        )}

      {createPortal(
        <ConfirmDialog
          open={!!aBorrar}
          title="Eliminar foto"
          message="La foto se va a borrar definitivamente. Esta acción no se puede deshacer."
          confirmLabel="Eliminar"
          loading={borrando}
          onConfirm={handleBorrar}
          onClose={() => setABorrar(null)}
        />,
        document.body
      )}
    </div>
  )
}

export default FotosField
