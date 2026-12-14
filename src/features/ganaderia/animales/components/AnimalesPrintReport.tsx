import { useMemo } from 'react'
import { createPortal } from 'react-dom'
import { formatCurrency, formatDate } from '@features/shared/lib/format'
import type { Animal } from '../../shared/types'

const SIN_DUENO_LABEL = 'Sin dueño'

type Grupo = {
  dueno: string
  animales: Animal[]
  pesoTotal: number
  valorTotal: number
}

type Props = {
  animales: Animal[]
  precioDe: (categoria: string) => number
  filtros: string[]
}

// Agrupa por dueño (alfabético, "Sin dueño" al final) con subtotales.
const agruparPorDueno = (animales: Animal[], precioDe: Props['precioDe']): Grupo[] => {
  const map = new Map<string, Grupo>()
  for (const a of animales) {
    const dueno = a.dueno?.trim() || SIN_DUENO_LABEL
    const g = map.get(dueno) ?? { dueno, animales: [], pesoTotal: 0, valorTotal: 0 }
    g.animales.push(a)
    g.pesoTotal += a.pesoKg
    g.valorTotal += a.pesoKg * precioDe(a.categoria)
    map.set(dueno, g)
  }
  return Array.from(map.values()).sort((x, y) => {
    if (x.dueno === SIN_DUENO_LABEL) return 1
    if (y.dueno === SIN_DUENO_LABEL) return -1
    return x.dueno.localeCompare(y.dueno, 'es')
  })
}

const formatKg = (kg: number) => `${new Intl.NumberFormat('es-AR').format(kg)} kg`

const COLUMNAS = ['Caravana', 'Nombre', 'Categoría', 'Raza', 'Sexo', 'Edad', 'Peso', 'Valor', 'Potrero', 'Ingreso', 'Estado']

// Reporte imprimible de animales por dueño. Se monta en <body> y solo es
// visible al imprimir (ver estilos .print-root en global.css).
export const AnimalesPrintReport = ({ animales, precioDe, filtros }: Props) => {
  const grupos = useMemo(() => agruparPorDueno(animales, precioDe), [animales, precioDe])
  const totalPeso = grupos.reduce((s, g) => s + g.pesoTotal, 0)
  const totalValor = grupos.reduce((s, g) => s + g.valorTotal, 0)

  return createPortal(
    <div className="print-root text-black bg-white text-[10px] leading-tight">
      <header className="mb-3 border-b border-black pb-2">
        <h1 className="text-base font-bold">Listado de animales por dueño</h1>
        <p>
          Emitido: {formatDate(new Date())} · {animales.length} animales · {grupos.length}{' '}
          {grupos.length === 1 ? 'dueño' : 'dueños'}
        </p>
        <p>Filtros: {filtros.length ? filtros.join(' · ') : 'ninguno'}</p>
      </header>

      {grupos.length === 0 && <p>No hay animales para los filtros seleccionados.</p>}

      {grupos.map((g) => (
        <section key={g.dueno} className="print-group mb-4">
          <h2 className="mb-1 text-xs font-bold">
            {g.dueno} — {g.animales.length} {g.animales.length === 1 ? 'animal' : 'animales'}
          </h2>
          <table className="w-full border-collapse">
            <thead>
              <tr>
                {COLUMNAS.map((c) => (
                  <th key={c} className="border border-gray-400 bg-gray-100 px-1 py-0.5 text-left font-semibold">
                    {c}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {g.animales.map((a) => (
                <tr key={a.id}>
                  <td className="border border-gray-400 px-1 py-0.5 font-semibold">{a.caravana || '—'}</td>
                  <td className="border border-gray-400 px-1 py-0.5">{a.nombre || '-'}</td>
                  <td className="border border-gray-400 px-1 py-0.5">{a.categoria}</td>
                  <td className="border border-gray-400 px-1 py-0.5">{a.raza}</td>
                  <td className="border border-gray-400 px-1 py-0.5">{a.sexo}</td>
                  <td className="border border-gray-400 px-1 py-0.5">{a.notaEdad || '—'}</td>
                  <td className="border border-gray-400 px-1 py-0.5 text-right">{formatKg(a.pesoKg)}</td>
                  <td className="border border-gray-400 px-1 py-0.5 text-right">
                    {formatCurrency(a.pesoKg * precioDe(a.categoria))}
                  </td>
                  <td className="border border-gray-400 px-1 py-0.5">{a.potrero}</td>
                  <td className="border border-gray-400 px-1 py-0.5">{formatDate(a.fechaIngreso)}</td>
                  <td className="border border-gray-400 px-1 py-0.5">{a.estado}</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="font-semibold">
                <td colSpan={6} className="border border-gray-400 px-1 py-0.5 text-right">
                  Subtotal {g.dueno}
                </td>
                <td className="border border-gray-400 px-1 py-0.5 text-right">{formatKg(g.pesoTotal)}</td>
                <td className="border border-gray-400 px-1 py-0.5 text-right">{formatCurrency(g.valorTotal)}</td>
                <td colSpan={3} className="border border-gray-400" />
              </tr>
            </tfoot>
          </table>
        </section>
      ))}

      {grupos.length > 1 && (
        <p className="mt-2 border-t border-black pt-1 text-xs font-bold">
          Total general: {animales.length} animales · {formatKg(totalPeso)} · {formatCurrency(totalValor)}
        </p>
      )}
    </div>,
    document.body
  )
}

export default AnimalesPrintReport
