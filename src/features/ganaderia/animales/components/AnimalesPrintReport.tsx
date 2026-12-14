import { useMemo } from 'react'
import { createPortal } from 'react-dom'
import { formatCurrency, formatDate } from '@features/shared/lib/format'
import type { Animal } from '../../shared/types'
import { puedePrenar } from '../../shared/constants'

const SIN_DUENO_LABEL = 'Sin dueño'

type Grupo = {
  dueno: string
  animales: Animal[]
  pesoTotal: number
  valorTotal: number
}

type PrintColumn = {
  key: string // misma clave que la columna de la tabla en pantalla
  label: string
  align?: 'right'
  render: (a: Animal) => string
}

type Props = {
  animales: Animal[]
  precioDe: (categoria: string) => number
  filtros: string[]
  isVisible: (key: string) => boolean
}

const formatKg = (kg: number) => `${new Intl.NumberFormat('es-AR').format(kg)} kg`

// Columnas imprimibles (texto plano), en el mismo orden y con las mismas claves
// que la tabla de AnimalesView: se imprimen solo las que están visibles.
const buildPrintColumns = (precioDe: Props['precioDe']): PrintColumn[] => [
  { key: 'caravana', label: 'Caravana', render: (a) => a.caravana || '—' },
  { key: 'nombre', label: 'Nombre', render: (a) => a.nombre || '-' },
  { key: 'categoria', label: 'Categoría', render: (a) => a.categoria },
  { key: 'raza', label: 'Raza', render: (a) => a.raza },
  { key: 'sexo', label: 'Sexo', render: (a) => a.sexo },
  { key: 'notaEdad', label: 'Edad', render: (a) => a.notaEdad || '—' },
  { key: 'peso', label: 'Peso', align: 'right', render: (a) => formatKg(a.pesoKg) },
  { key: 'valor', label: 'Valor', align: 'right', render: (a) => formatCurrency(a.pesoKg * precioDe(a.categoria)) },
  { key: 'potrero', label: 'Potrero', render: (a) => a.potrero },
  { key: 'dueno', label: 'Dueño', render: (a) => a.dueno || '-' },
  { key: 'ingreso', label: 'Ingreso', render: (a) => formatDate(a.fechaIngreso) },
  { key: 'prenez', label: 'Preñez', render: (a) => (!puedePrenar(a.categoria) ? '—' : a.prenada ? 'Preñada' : 'No') },
  { key: 'aprovis', label: 'APROVIS', render: (a) => (a.registradaAprovis ? 'Registrada' : 'No') },
  { key: 'estado', label: 'Estado', render: (a) => a.estado },
]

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

const cell = 'border border-gray-400 px-1 py-0.5'

// Reporte imprimible de animales por dueño. Se monta en <body> y solo es
// visible al imprimir (ver estilos .print-root en global.css).
export const AnimalesPrintReport = ({ animales, precioDe, filtros, isVisible }: Props) => {
  const grupos = useMemo(() => agruparPorDueno(animales, precioDe), [animales, precioDe])
  const columnas = buildPrintColumns(precioDe).filter((c) => isVisible(c.key))
  const conPeso = isVisible('peso')
  const conValor = isVisible('valor')
  const conSubtotales = conPeso || conValor
  const totalPeso = grupos.reduce((s, g) => s + g.pesoTotal, 0)
  const totalValor = grupos.reduce((s, g) => s + g.valorTotal, 0)

  // Celda del pie de cada grupo: label en la primera columna, subtotales
  // debajo de Peso / Valor, el resto vacío.
  const subtotalCell = (c: PrintColumn, i: number, g: Grupo) => {
    if (c.key === 'peso') return formatKg(g.pesoTotal)
    if (c.key === 'valor') return formatCurrency(g.valorTotal)
    return i === 0 ? 'Subtotal' : ''
  }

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
                {columnas.map((c) => (
                  <th
                    key={c.key}
                    className={`${cell} bg-gray-100 font-semibold ${c.align === 'right' ? 'text-right' : 'text-left'}`}
                  >
                    {c.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {g.animales.map((a) => (
                <tr key={a.id}>
                  {columnas.map((c) => (
                    <td
                      key={c.key}
                      className={`${cell} ${c.align === 'right' ? 'text-right' : ''} ${c.key === 'caravana' ? 'font-semibold' : ''}`}
                    >
                      {c.render(a)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
            {conSubtotales && (
              <tfoot>
                <tr className="font-semibold">
                  {columnas.map((c, i) => (
                    <td key={c.key} className={`${cell} ${c.align === 'right' ? 'text-right' : ''}`}>
                      {subtotalCell(c, i, g)}
                    </td>
                  ))}
                </tr>
              </tfoot>
            )}
          </table>
        </section>
      ))}

      {grupos.length > 1 && (
        <p className="mt-2 border-t border-black pt-1 text-xs font-bold">
          Total general: {animales.length} animales
          {conPeso && ` · ${formatKg(totalPeso)}`}
          {conValor && ` · ${formatCurrency(totalValor)}`}
        </p>
      )}
    </div>,
    document.body
  )
}

export default AnimalesPrintReport
