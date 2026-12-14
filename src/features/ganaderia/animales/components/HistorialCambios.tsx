import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { ChevronDown, ChevronRight, History } from 'lucide-react'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import {
  HistorialEntry,
  camposCambiados,
  fetchHistorialAnimal,
  formatFechaHora,
  formatValor,
  labelCampo,
  resumenEntry,
} from '../historial.api'

// Bajo el prefijo 'ganaderia.animales': se refresca solo con cualquier alta/edición/foto.
export const historialKey = (animalId: string) => ['ganaderia.animales', 'historial', animalId]

// Una entrada del historial: resumen (fecha · usuario · campos) que al
// tocarla despliega el detalle antes → después de cada campo.
const EntryRow = ({ e }: { e: HistorialEntry }) => {
  const [open, setOpen] = useState(false)
  const campos = camposCambiados(e)
  const expandible = e.accion === 'edicion' && campos.length > 0
  return (
    <li className="py-2">
      <button
        type="button"
        disabled={!expandible}
        onClick={() => setOpen((o) => !o)}
        className="flex w-full items-start gap-1.5 text-left disabled:cursor-default"
      >
        <span className="mt-0.5 text-gray-400">
          {expandible ? open ? <ChevronDown size={14} /> : <ChevronRight size={14} /> : <span className="inline-block w-[14px]" />}
        </span>
        <span className="flex-1 min-w-0">
          <span className="block text-sm font-medium text-gray-800 dark:text-gray-100">{resumenEntry(e)}</span>
          <span className="block text-xs text-gray-500 dark:text-gray-400">
            {formatFechaHora(e.fecha)}
            {e.usuario ? ` · ${e.usuario}` : ''}
          </span>
        </span>
      </button>
      {open && (
        <table className="mt-2 ml-5 w-[calc(100%-1.25rem)] text-xs">
          <tbody>
            {campos.map((c) => (
              <tr key={c} className="align-top">
                <td className="py-0.5 pr-2 font-medium text-gray-600 dark:text-gray-300 whitespace-nowrap">{labelCampo(c)}</td>
                <td className="py-0.5 text-gray-500 dark:text-gray-400 line-through decoration-gray-400/60">
                  {formatValor(c, e.cambios[c].antes)}
                </td>
                <td className="py-0.5 px-1 text-gray-400">→</td>
                <td className="py-0.5 font-medium text-gray-800 dark:text-gray-100">{formatValor(c, e.cambios[c].despues)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </li>
  )
}

// Lista del historial de un animal (más reciente primero).
export const HistorialList = ({ animalId, enabled = true }: { animalId: string; enabled?: boolean }) => {
  const { data, isLoading, isError } = useQuery({
    queryKey: historialKey(animalId),
    queryFn: () => fetchHistorialAnimal(animalId),
    enabled,
  })
  if (isLoading) return <p className="py-2 text-sm text-gray-400">Cargando historial…</p>
  if (isError) return <p className="py-2 text-sm text-rose-500">No se pudo cargar el historial.</p>
  if (!data?.length)
    return <p className="py-2 text-sm text-gray-400">Sin cambios registrados todavía.</p>
  return (
    <ul className="divide-y divide-gray-100 dark:divide-gray-700">
      {data.map((e) => (
        <EntryRow key={e.id} e={e} />
      ))}
    </ul>
  )
}

// Celda "Últ. edición" de la tabla: fecha; al tocarla despliega el historial.
export const UltimaEdicionCell = ({ animalId, fecha }: { animalId: string; fecha?: string }) => {
  const [open, setOpen] = useState(false)
  if (!fecha) return <>—</>
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          onClick={(ev) => ev.stopPropagation()}
          title="Ver historial de cambios"
          className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 -mx-1.5 text-left hover:bg-main-50 dark:hover:bg-gray-700 underline decoration-dotted underline-offset-2"
        >
          <History size={13} className="shrink-0 text-gray-400" />
          {formatFechaHora(fecha)}
        </button>
      </PopoverTrigger>
      <PopoverContent
        align="end"
        onClick={(ev) => ev.stopPropagation()}
        className="w-80 max-h-96 overflow-y-auto p-3 bg-white dark:bg-gray-800 border-gray-200 dark:border-gray-700 z-[100]"
      >
        <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400">
          Historial de cambios
        </p>
        <HistorialList animalId={animalId} enabled={open} />
      </PopoverContent>
    </Popover>
  )
}
