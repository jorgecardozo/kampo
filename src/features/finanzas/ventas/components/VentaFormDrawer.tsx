import { useEffect, useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { toast } from 'react-toastify'
import { Trash2 } from 'lucide-react'
import { Drawer } from '@features/shared/ui/Drawer'
import { ArchiveButton } from '@features/shared/ui/trash'
import { Field, inputClass } from '@features/shared/ui/FormModal'
import { DecimalInput } from '@features/shared/ui/DecimalInput'
import FilterSelect from '@features/shared/ui/FilterSelect'
import { SearchInput } from '@features/shared/ui/primitives'
import { formatCurrency, formatDate, toISODate } from '@features/shared/lib/format'
import { useAnimales } from '@features/ganaderia/animales/useAnimales'
import { useDuenos } from '@features/ganaderia/duenos/useDuenos'
import { usePrecios, useSavePrecios } from '@features/ganaderia/precios/usePrecios'
import { CATEGORIAS, POTREROS } from '@features/ganaderia/shared/constants'
import type { Animal, CategoriaAnimal } from '@features/ganaderia/shared/types'
import { AreaVenta, Venta, VentaAnimalLine, VentaInput, fetchVentaAnimales } from '../ventas.api'
import { useArchiveVenta, useCreateVenta, useUpdateVenta } from '../useVentas'
import { type PesajeModo, type PrecioModo, calcularPrecioVenta } from '../precioVenta'
import { type CuotaForm, calcularCobros, diasEntre, porcentajesEfectivos, validarCuotas } from '../cobros'

type Props = {
  open: boolean
  onClose: () => void
  initial?: Venta | null
  items?: Venta[]
  onNavigate?: (v: Venta) => void
}

type Mode = 'animales' | 'otro'

// Identificador legible: caravana → nombre → "Sin caravana #xxxx" (código corto
// derivado del id, como desempate cuando el animal no tiene chapita ni nombre).
const animalLabel = (a: { caravana?: string; nombre?: string; id?: string; animalId?: string }) => {
  if (a.caravana) return a.caravana
  if (a.nombre) return a.nombre
  const ref = a.id || a.animalId
  return ref ? `Sin caravana #${ref.slice(0, 4)}` : 'Sin caravana'
}

// Detalle para distinguir animales sin caravana en el selector.
const animalDetalle = (a: Animal) =>
  [a.categoria, a.raza, a.color, a.potrero, a.dueno, `${a.pesoKg}kg`].filter(Boolean).join(' · ')

const formatKg = (kg: number) =>
  `${new Intl.NumberFormat('es-AR', { maximumFractionDigits: 1 }).format(kg || 0)} kg`

// Fila del resumen de la cuenta.
const Fila = ({ label, value }: { label: string; value: string }) => (
  <div className="flex items-center justify-between gap-2">
    <dt className="text-gray-500 dark:text-gray-400">{label}</dt>
    <dd className="font-medium text-gray-700 dark:text-gray-200">{value}</dd>
  </div>
)

// Botones de opción única (ej: Por kilo / Por cabeza / Monto total).
const Segmented = ({
  label,
  value,
  onChange,
  options,
}: {
  label: string
  value: string
  onChange: (v: string) => void
  options: { value: string; label: string }[]
}) => (
  <div>
    <span className="mb-1 block text-xs font-medium text-gray-500 dark:text-gray-400">{label}</span>
    <div className="flex w-full rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-900 p-1">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          onClick={() => onChange(o.value)}
          className={`flex-1 rounded-md px-2 py-1.5 text-xs sm:text-sm font-semibold transition-colors ${
            value === o.value ? 'bg-main-600 text-white shadow-sm' : 'text-gray-500 dark:text-gray-300 hover:text-gray-700'
          }`}
        >
          {o.label}
        </button>
      ))}
    </div>
  </div>
)

export const VentaFormDrawer = ({ open, onClose, initial, items, onNavigate }: Props) => {
  const isEdit = !!initial
  const idx = items && initial ? items.findIndex((x) => x.id === initial.id) : -1
  const canPrev = idx > 0
  const canNext = idx >= 0 && idx < (items?.length ?? 0) - 1

  const [mode, setMode] = useState<Mode>('animales')
  const [fecha, setFecha] = useState(toISODate(new Date()))
  const [area, setArea] = useState<AreaVenta>('ganaderia')
  const [concepto, setConcepto] = useState('')
  const [monto, setMonto] = useState<number | string>(0)
  const [detalle, setDetalle] = useState('')
  const [lines, setLines] = useState<VentaAnimalLine[]>([])
  const [search, setSearch] = useState('')
  const [fPotrero, setFPotrero] = useState('')
  const [fCategoria, setFCategoria] = useState('')
  const [fDueno, setFDueno] = useState('')
  // Precio de la venta (lo pactado ese día; el precio general es solo referencia).
  const [precioModo, setPrecioModo] = useState<PrecioModo>('kilo')
  const [pesajeModo, setPesajeModo] = useState<PesajeModo>('tropa')
  const [precio, setPrecio] = useState(0)
  const [pesoBalanza, setPesoBalanza] = useState(0)
  const [desbaste, setDesbaste] = useState(0)
  const [comision, setComision] = useState(0)
  const [actualizarRef, setActualizarRef] = useState(false)
  const { mutateAsync: savePrecios } = useSavePrecios()
  // Cuotas de cobro (vacío = contado).
  const [cuotas, setCuotas] = useState<CuotaForm[]>([])

  const { data: animales } = useAnimales({ estado: 'Activo' })
  const { data: duenos } = useDuenos()
  const { data: precios } = usePrecios()
  const { mutateAsync: create, isPending: creating } = useCreateVenta()
  const { mutateAsync: update, isPending: updating } = useUpdateVenta()
  const { mutateAsync: archive, isPending: archiving } = useArchiveVenta()

  const precioDe = (categoria?: string) => precios?.find((p) => p.categoria === categoria)?.precioKg ?? 0

  // Al editar una venta de ganado, traemos sus líneas de animales.
  const { data: lineasExistentes } = useQuery({
    queryKey: ['finanzas.ventas', 'lineas', initial?.id],
    queryFn: () => fetchVentaAnimales(initial!.id),
    enabled: isEdit && open && (initial?.animalesCount ?? 0) > 0,
  })

  useEffect(() => {
    if (!open) return
    if (initial) {
      const esGanado = (initial.animalesCount ?? 0) > 0
      setMode(esGanado ? 'animales' : 'otro')
      setFecha(initial.fecha)
      setArea(initial.area)
      setConcepto(initial.concepto)
      setMonto(initial.monto)
      setDetalle(initial.detalle ?? '')
      setLines([])
      const c = initial.precioConfig
      setPrecioModo(c?.precioModo ?? 'kilo')
      setPesajeModo(c?.pesajeModo ?? 'individual')
      setPrecio(c?.precio ?? 0)
      setPesoBalanza(c?.pesoBalanzaKg ?? 0)
      setDesbaste(c?.desbastePct ?? 0)
      setComision(c?.comisionPct ?? 0)
    } else {
      setMode('animales')
      setFecha(toISODate(new Date()))
      setArea('ganaderia')
      setConcepto('')
      setMonto(0)
      setDetalle('')
      setLines([])
      setPrecioModo('kilo')
      setPesajeModo('tropa')
      setPrecio(0)
      setPesoBalanza(0)
      setDesbaste(0)
      setComision(0)
    }
    setActualizarRef(false)
    setCuotas(
      (initial?.cobros ?? []).map((c) => ({
        dias: diasEntre(initial!.fecha, c.vencimiento),
        porcentaje: c.porcentaje,
        cobrado: c.cobrado,
        fechaCobro: c.fechaCobro,
      }))
    )
    setSearch('')
    setFPotrero('')
    setFCategoria('')
    setFDueno('')
  }, [open, initial])

  // Cuando llegan las líneas existentes (edición de venta de ganado), precargar.
  // En el form, pesoKg de cada línea es el peso de BALANZA (antes de desbaste);
  // en la base se guarda el vendido (neto), así que se vuelve a llevar a bruto.
  useEffect(() => {
    if (!lineasExistentes) return
    const c = initial?.precioConfig
    const factor = 1 - (c?.desbastePct ?? 0) / 100
    setLines(lineasExistentes.map((l) => ({ ...l, pesoKg: factor > 0 ? Math.round((l.pesoKg / factor) * 100) / 100 : l.pesoKg })))
    // Ventas anteriores (precio por animal): se toma el precio/kg de la primera línea.
    if (!c && lineasExistentes.length) setPrecio(lineasExistentes[0].precioKg)
  }, [lineasExistentes, initial])

  const calculo = useMemo(
    () =>
      calcularPrecioVenta(
        { precioModo, pesajeModo, precio, pesoBalanzaKg: pesoBalanza, desbastePct: desbaste, comisionPct: comision },
        lines.map((l) => ({ animalId: l.animalId, pesoBalanzaKg: Number(l.pesoKg) || 0 }))
      ),
    [precioModo, pesajeModo, precio, pesoBalanza, desbaste, comision, lines]
  )
  const total = calculo.neto
  // Peso que tienen cargado los animales elegidos (ayuda para la balanza).
  const pesoCargado = useMemo(() => lines.reduce((s, l) => s + (Number(l.pesoKg) || 0), 0), [lines])
  const categoriasVendidas = useMemo(
    () => Array.from(new Set(lines.map((l) => l.categoria).filter(Boolean))) as CategoriaAnimal[],
    [lines]
  )
  // Precio de referencia (Precios) para sugerir el precio/kg al elegir animales.
  const precioReferencia = categoriasVendidas.length === 1 ? precioDe(categoriasVendidas[0]) : 0
  useEffect(() => {
    if (!isEdit && precioModo === 'kilo' && precio === 0 && precioReferencia > 0) setPrecio(precioReferencia)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [precioReferencia])

  const selectedIds = useMemo(() => new Set(lines.map((l) => l.animalId)), [lines])

  // Animales activos que matchean los filtros del picker.
  const filtrados = useMemo(() => {
    const q = search.toLowerCase()
    return (animales ?? []).filter(
      (a) =>
        (!q ||
          (a.caravana?.toLowerCase().includes(q) ?? false) ||
          (a.nombre?.toLowerCase().includes(q) ?? false) ||
          a.raza.toLowerCase().includes(q) ||
          a.color.toLowerCase().includes(q)) &&
        (!fPotrero || a.potrero === fPotrero) &&
        (!fCategoria || a.categoria === fCategoria) &&
        (!fDueno || a.dueno === fDueno)
    )
  }, [animales, search, fPotrero, fCategoria, fDueno])

  const allFilteredSelected = filtrados.length > 0 && filtrados.every((a) => selectedIds.has(a.id))

  const addAnimal = (a: Animal) =>
    setLines((prev) => [
      ...prev,
      {
        animalId: a.id,
        caravana: a.caravana,
        nombre: a.nombre,
        categoria: a.categoria,
        pesoKg: a.pesoKg,
        precioKg: precioDe(a.categoria),
      },
    ])
  const removeLine = (animalId: string) => setLines((prev) => prev.filter((l) => l.animalId !== animalId))
  const toggleAnimal = (a: Animal) => (selectedIds.has(a.id) ? removeLine(a.id) : addAnimal(a))
  const toggleAllFiltered = () =>
    allFilteredSelected
      ? setLines((prev) => prev.filter((l) => !filtrados.some((a) => a.id === l.animalId)))
      : setLines((prev) => {
          const usados = new Set(prev.map((l) => l.animalId))
          const nuevos = filtrados
            .filter((a) => !usados.has(a.id))
            .map((a) => ({
              animalId: a.id,
              caravana: a.caravana,
              nombre: a.nombre,
              categoria: a.categoria,
              pesoKg: a.pesoKg,
              precioKg: precioDe(a.categoria),
            }))
          return [...prev, ...nuevos]
        })
  const setLine = (animalId: string, k: 'pesoKg' | 'precioKg', v: any) =>
    setLines((prev) => prev.map((l) => (l.animalId === animalId ? { ...l, [k]: v } : l)))

  // Total a cobrar según el tipo de venta (para repartir en cuotas).
  const totalACobrar = mode === 'animales' ? total : Number(monto) || 0
  const cobrosCalculados = useMemo(() => calcularCobros(totalACobrar, fecha, cuotas), [totalACobrar, fecha, cuotas])
  const pctsCuotas = porcentajesEfectivos(cuotas)
  const setCuota = (i: number, patch: Partial<CuotaForm>) =>
    setCuotas((prev) => prev.map((c, j) => (j === i ? { ...c, ...patch } : c)))
  const agregarCuota = () =>
    setCuotas((prev) => {
      // La nueva pasa a ser "el resto": la que era última queda con su % actual.
      const pcts = porcentajesEfectivos(prev)
      const fijadas = prev.map((c, i) => ({ ...c, porcentaje: pcts[i] / (i === prev.length - 1 ? 2 : 1) }))
      const ultimoDia = prev.length ? Number(prev[prev.length - 1].dias) || 0 : 0
      return [...fijadas, { dias: ultimoDia + 15, porcentaje: 0, cobrado: false }]
    })
  const quitarCuota = (i: number) => setCuotas((prev) => prev.filter((_, j) => j !== i))

  const handleSubmit = async () => {
    const errorCuotas = validarCuotas(cuotas)
    if (errorCuotas) {
      toast.error(errorCuotas, { theme: 'colored' })
      return
    }
    const cobros = cobrosCalculados.map((c) => ({ ...c, fechaCobro: c.cobrado ? c.fechaCobro || toISODate(new Date()) : undefined }))
    let input: VentaInput
    if (mode === 'animales') {
      if (lines.length === 0) {
        toast.error('Agregá al menos un animal', { theme: 'colored' })
        return
      }
      if (!(precio > 0)) {
        toast.error(
          precioModo === 'kilo' ? 'Poné el precio por kilo de la venta' : precioModo === 'cabeza' ? 'Poné el precio por cabeza' : 'Poné el monto total de la venta',
          { theme: 'colored' }
        )
        return
      }
      if (precioModo === 'kilo' && !(calculo.pesoNetoKg > 0)) {
        toast.error(pesajeModo === 'tropa' ? 'Poné los kilos de la balanza' : 'Poné el peso de cada animal', { theme: 'colored' })
        return
      }
      const porId = new Map(calculo.lineas.map((l) => [l.animalId, l]))
      input = {
        fecha,
        area: 'ganaderia',
        concepto: concepto.trim() || `Venta de ${lines.length} animal(es)`,
        monto: calculo.neto,
        montoBruto: calculo.bruto,
        detalle,
        precioConfig: { precioModo, pesajeModo, precio, pesoBalanzaKg: calculo.pesoBalanzaKg, desbastePct: desbaste, comisionPct: comision },
        animales: lines.map((l) => {
          const c = porId.get(l.animalId)!
          return { ...l, pesoKg: c.pesoKg, precioKg: c.precioKg, subtotal: c.subtotal }
        }),
        cobros,
      }
    } else {
      if (!concepto.trim()) {
        toast.error('El concepto es obligatorio', { theme: 'colored' })
        return
      }
      input = { fecha, area, concepto: concepto.trim(), monto: Number(monto) || 0, detalle, cobros }
    }
    try {
      if (isEdit) {
        await update({ id: initial!.id, input })
        toast.success('Venta actualizada', { theme: 'colored' })
      } else {
        await create(input)
        toast.success(
          mode === 'animales' ? `Venta registrada · ${lines.length} animal(es) marcados como Vendido` : 'Venta registrada',
          { theme: 'colored' }
        )
      }
      if (mode === 'animales' && actualizarRef && precioModo === 'kilo' && categoriasVendidas.length) {
        // El precio de referencia (capital de ganado) pasa a ser el de esta venta.
        const nuevos = new Map<CategoriaAnimal, number>((precios ?? []).map((p) => [p.categoria, p.precioKg]))
        categoriasVendidas.forEach((c) => nuevos.set(c, precio))
        try {
          await savePrecios(Array.from(nuevos, ([categoria, precioKg]) => ({ categoria, precioKg })))
        } catch {
          toast.error('La venta se guardó, pero no se pudo actualizar el precio de referencia', { theme: 'colored' })
        }
      }
      onClose()
    } catch {
      toast.error('Ocurrió un error al guardar la venta', { theme: 'colored' })
    }
  }

  const handleArchive = async () => {
    if (!isEdit) return
    try {
      await archive(initial!.id)
      toast.success('Venta archivada · los animales volvieron a Activo', { theme: 'colored' })
      onClose()
    } catch {
      toast.error('No se pudo archivar', { theme: 'colored' })
    }
  }

  const modeBtn = (m: Mode, label: string) => (
    <button
      type="button"
      onClick={() => setMode(m)}
      disabled={isEdit}
      className={`flex-1 rounded-lg px-3 py-2 text-sm font-semibold transition-colors ${
        mode === m ? 'bg-main-600 text-white shadow-sm' : 'text-gray-500 dark:text-gray-300 hover:text-gray-700 dark:hover:text-white'
      } ${isEdit ? 'opacity-60 cursor-not-allowed' : ''}`}
    >
      {label}
    </button>
  )

  return (
    <Drawer
      open={open}
      title={isEdit ? 'Editar venta' : 'Registrar venta'}
      subtitle={mode === 'animales' ? 'Venta de ganado' : 'Otro ingreso'}
      onClose={onClose}
      onSubmit={handleSubmit}
      submitting={creating || updating}
      submitLabel={isEdit ? 'Guardar cambios' : 'Registrar venta'}
      onPrev={onNavigate && canPrev ? () => onNavigate(items![idx - 1]) : undefined}
      onNext={onNavigate && canNext ? () => onNavigate(items![idx + 1]) : undefined}
      canPrev={canPrev}
      canNext={canNext}
      navLabel={idx >= 0 && items ? `${idx + 1} / ${items.length}` : undefined}
      secondaryActions={isEdit ? <ArchiveButton onClick={handleArchive} pending={archiving} /> : undefined}
    >
      {/* Selector de tipo de venta (bloqueado al editar) */}
      <div className="md:col-span-2">
        <div className="inline-flex w-full rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-900 p-1">
          {modeBtn('animales', '🐄 Venta de animales')}
          {modeBtn('otro', '💵 Otro ingreso')}
        </div>
        {isEdit && <p className="mt-1 text-xs text-gray-400">El tipo de venta no se puede cambiar al editar.</p>}
      </div>

      <Field label="Fecha">
        <input type="date" className={inputClass} value={fecha} onChange={(e) => setFecha(e.target.value)} />
      </Field>

      {mode === 'otro' && (
        <Field label="Área">
          <FilterSelect
            value={area}
            onChange={(v) => setArea(v as AreaVenta)}
            options={[
              { value: 'campo', label: 'Campo' },
              { value: 'ganaderia', label: 'Ganadería' },
            ]}
          />
        </Field>
      )}

      <Field label="Concepto" full={mode === 'animales'}>
        <input
          className={inputClass}
          value={concepto}
          onChange={(e) => setConcepto(e.target.value)}
          placeholder={mode === 'animales' ? `Ej: Venta a frigorífico (se autocompleta)` : 'Ej: Venta de soja (12 t)'}
        />
      </Field>

      {mode === 'otro' && (
        <Field label="Monto ($)">
          <DecimalInput className={inputClass} value={monto} onChange={setMonto} />
        </Field>
      )}

      <Field label="Detalle / comprador" full={mode === 'animales'}>
        <input className={inputClass} value={detalle} onChange={(e) => setDetalle(e.target.value)} />
      </Field>

      {/* Venta de animales: picker (buscador + filtros) + precios por animal */}
      {mode === 'animales' && (
        <div className="md:col-span-2 space-y-3">
          {/* Picker: elegí qué animales estás vendiendo */}
          <div>
            <div className="mb-2 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-gray-700 dark:text-gray-200">Elegí los animales</h3>
              <span className="text-xs text-gray-400">
                {filtrados.length} en la lista · {lines.length} elegidos
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 mb-2">
              <SearchInput value={search} onChange={setSearch} placeholder="Buscar caravana, nombre, raza o color…" />
              <FilterSelect
                value={fPotrero}
                onChange={setFPotrero}
                placeholder="Todos los potreros"
                options={[{ value: '', label: 'Todos los potreros' }, ...POTREROS.map((p) => ({ value: p, label: p }))]}
              />
              <FilterSelect
                value={fCategoria}
                onChange={setFCategoria}
                placeholder="Todas las categorías"
                options={[{ value: '', label: 'Todas las categorías' }, ...CATEGORIAS.map((c) => ({ value: c, label: c }))]}
              />
              <FilterSelect
                isSearchable
                value={fDueno}
                onChange={setFDueno}
                placeholder="Todos los dueños"
                options={[{ value: '', label: 'Todos los dueños' }, ...(duenos ?? []).map((d) => ({ value: d.nombre, label: d.nombre }))]}
              />
            </div>

            <label className="flex items-center gap-2 py-1 text-sm font-medium text-main-700 dark:text-main-400 cursor-pointer">
              <input type="checkbox" checked={allFilteredSelected} onChange={toggleAllFiltered} className="h-4 w-4 accent-main-600" />
              Seleccionar todos los filtrados ({filtrados.length})
            </label>

            <div className="max-h-56 overflow-y-auto rounded-lg border border-gray-200 dark:border-gray-700 divide-y divide-gray-100 dark:divide-gray-700/60">
              {filtrados.length === 0 ? (
                <p className="py-6 text-center text-sm text-gray-400">No hay animales activos que coincidan</p>
              ) : (
                filtrados.map((a) => (
                  <label
                    key={a.id}
                    className="flex items-center gap-3 px-3 py-2 text-sm cursor-pointer hover:bg-main-50 dark:hover:bg-gray-700/40"
                  >
                    <input
                      type="checkbox"
                      checked={selectedIds.has(a.id)}
                      onChange={() => toggleAnimal(a)}
                      className="h-4 w-4 accent-main-600"
                    />
                    <span className="font-semibold text-gray-800 dark:text-white">{animalLabel(a)}</span>
                    <span className="text-gray-500 dark:text-gray-400">{animalDetalle(a)}</span>
                  </label>
                ))
              )}
            </div>
          </div>

          {/* Precio de la venta: lo pactado ese día (no el precio general). */}
          <h3 className="text-sm font-semibold text-gray-700 dark:text-gray-200">Precio de esta venta</h3>
          {lines.length === 0 ? (
            <p className="rounded-lg border border-dashed border-gray-300 dark:border-gray-700 py-8 text-center text-sm text-gray-400">
              Marcá arriba los animales que estás vendiendo y después cargá el precio que te pagaron.
            </p>
          ) : (
            <div className="space-y-3 rounded-lg border border-gray-200 dark:border-gray-700 p-3">
              <Segmented
                label="¿Cómo se vendió?"
                value={precioModo}
                onChange={(v) => setPrecioModo(v as PrecioModo)}
                options={[
                  { value: 'kilo', label: 'Por kilo' },
                  { value: 'cabeza', label: 'Por cabeza' },
                  { value: 'total', label: 'Monto total' },
                ]}
              />
              <Segmented
                label="¿Cómo se pesaron?"
                value={pesajeModo}
                onChange={(v) => setPesajeModo(v as PesajeModo)}
                options={[
                  { value: 'tropa', label: 'Todos juntos (balanza)' },
                  { value: 'individual', label: 'Cada uno' },
                ]}
              />

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {pesajeModo === 'tropa' && (
                  <Field label="Kilos de la balanza (todos juntos)">
                    <DecimalInput className={inputClass} value={pesoBalanza} onChange={setPesoBalanza} placeholder="Ej: 1660" />
                    <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
                      Se divide por los {lines.length} animales
                      {pesoBalanza > 0 && ` · ${formatKg(pesoBalanza / lines.length)} c/u`}.
                      {pesoCargado > 0 && ` Peso cargado en la app: ${formatKg(pesoCargado)}.`}
                    </p>
                  </Field>
                )}
                <Field
                  label={
                    precioModo === 'kilo' ? 'Precio por kilo ($/kg)' : precioModo === 'cabeza' ? 'Precio por cabeza ($)' : 'Total de la liquidación ($)'
                  }
                >
                  <DecimalInput className={inputClass} value={precio} onChange={setPrecio} />
                  {precioModo === 'kilo' && precioReferencia > 0 && (
                    <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
                      Precio de referencia: {formatCurrency(precioReferencia)}/kg. Poné el que te pagaron.
                    </p>
                  )}
                </Field>
                <Field label="Desbaste (%)">
                  <DecimalInput className={inputClass} value={desbaste} onChange={setDesbaste} placeholder="Ej: 3" />
                  <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">Kilos que se descuentan de la balanza.</p>
                </Field>
                <Field label="Comisión (%)">
                  <DecimalInput className={inputClass} value={comision} onChange={setComision} placeholder="0 si no hay" />
                </Field>
              </div>

              {/* Detalle por animal: en pesaje individual se carga el peso de cada uno. */}
              <details open={pesajeModo === 'individual'} className="rounded-lg border border-gray-200 dark:border-gray-700">
                <summary className="cursor-pointer px-3 py-2 text-sm font-medium text-gray-700 dark:text-gray-200">
                  {pesajeModo === 'individual' ? 'Peso de cada animal' : `Ver los ${lines.length} animales`}
                </summary>
                <ul className="divide-y divide-gray-100 dark:divide-gray-700/60">
                  {lines.map((l) => {
                    const c = calculo.lineas.find((x) => x.animalId === l.animalId)
                    return (
                      <li key={l.animalId} className="flex items-center gap-2 px-3 py-2 text-sm">
                        <div className="min-w-0 flex-1">
                          <span className="font-semibold text-gray-800 dark:text-white">{animalLabel(l)}</span>
                          <span className="ml-1 text-xs text-gray-400">{l.categoria}</span>
                          <div className="text-xs text-gray-500 dark:text-gray-400">
                            {formatKg(c?.pesoKg ?? 0)} vendidos · {formatCurrency(c?.subtotal ?? 0)}
                          </div>
                        </div>
                        {pesajeModo === 'individual' && (
                          <DecimalInput
                            aria-label={`Peso de ${animalLabel(l)}`}
                            className={`${inputClass} w-24 py-1`}
                            value={l.pesoKg}
                            onChange={(v) => setLine(l.animalId, 'pesoKg', v)}
                          />
                        )}
                        <button
                          type="button"
                          onClick={() => removeLine(l.animalId)}
                          className="rounded-md p-1 text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-900/30"
                          title="Quitar"
                        >
                          <Trash2 size={15} />
                        </button>
                      </li>
                    )
                  })}
                </ul>
              </details>

              {/* Resumen de la cuenta */}
              <dl className="space-y-1 rounded-lg bg-slate-50 dark:bg-gray-700/40 p-3 text-sm">
                <Fila label={`Kilos de balanza (${lines.length} animales)`} value={formatKg(calculo.pesoBalanzaKg)} />
                {desbaste > 0 && <Fila label={`Desbaste ${desbaste}%`} value={`− ${formatKg(calculo.desbasteKg)}`} />}
                <Fila label="Kilos vendidos" value={formatKg(calculo.pesoNetoKg)} />
                {calculo.precioKgPromedio > 0 && precioModo !== 'kilo' && (
                  <Fila label="Precio por kilo resultante" value={`${formatCurrency(calculo.precioKgPromedio)}/kg`} />
                )}
                <Fila label="Total" value={formatCurrency(calculo.bruto)} />
                {comision > 0 && <Fila label={`Comisión ${comision}%`} value={`− ${formatCurrency(calculo.comision)}`} />}
                <div className="flex items-center justify-between border-t border-gray-200 dark:border-gray-600 pt-1.5">
                  <dt className="font-semibold text-gray-700 dark:text-gray-200">A cobrar</dt>
                  <dd className="text-base font-bold text-emerald-600 dark:text-emerald-400">{formatCurrency(calculo.neto)}</dd>
                </div>
              </dl>

              {precioModo === 'kilo' && precio > 0 && categoriasVendidas.length > 0 && (
                <label className="flex items-start gap-2 text-sm text-gray-600 dark:text-gray-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={actualizarRef}
                    onChange={(e) => setActualizarRef(e.target.checked)}
                    className="mt-0.5 h-4 w-4 accent-main-600"
                  />
                  <span>
                    Usar {formatCurrency(precio)}/kg como precio de referencia de {categoriasVendidas.join(', ')} (para el
                    capital de ganado).
                  </span>
                </label>
              )}
            </div>
          )}
          <p className="mt-2 text-xs text-gray-400">
            Al guardar, estos animales pasan a estado <b>Vendido</b> y salen del capital de ganado.
          </p>
        </div>
      )}
      {/* Forma de cobro: contado o en cuotas (ej: 30% a 15 días y el resto a 30). */}
      <div className="md:col-span-2 space-y-2">
        <h3 className="text-sm font-semibold text-gray-700 dark:text-gray-200">Forma de cobro</h3>
        <Segmented
          label="¿Cómo te pagan?"
          value={cuotas.length ? 'cuotas' : 'contado'}
          onChange={(v) =>
            setCuotas(
              v === 'cuotas'
                ? [
                    { dias: 15, porcentaje: 30, cobrado: false },
                    { dias: 30, porcentaje: 0, cobrado: false },
                  ]
                : []
            )
          }
          options={[
            { value: 'contado', label: 'Contado' },
            { value: 'cuotas', label: 'En cuotas / a plazo' },
          ]}
        />
        {cuotas.length > 0 && (
          <div className="space-y-2 rounded-lg border border-gray-200 dark:border-gray-700 p-3">
            {cuotas.map((c, i) => {
              const ultima = i === cuotas.length - 1
              const calc = cobrosCalculados[i]
              return (
                <div key={i} className="rounded-lg bg-slate-50 dark:bg-gray-700/40 p-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-gray-600 dark:text-gray-300">Cuota {i + 1}</span>
                    {cuotas.length > 1 && (
                      <button
                        type="button"
                        onClick={() => quitarCuota(i)}
                        className="rounded-md p-1 text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-900/30"
                        title="Quitar cuota"
                      >
                        <Trash2 size={14} />
                      </button>
                    )}
                  </div>
                  <div className="mt-1 grid grid-cols-2 gap-2">
                    <label className="flex flex-col gap-1">
                      <span className="text-[11px] text-gray-500 dark:text-gray-400">A los (días)</span>
                      <DecimalInput
                        className={`${inputClass} py-1`}
                        value={c.dias}
                        onChange={(v) => setCuota(i, { dias: Math.round(v) })}
                      />
                    </label>
                    <label className="flex flex-col gap-1">
                      <span className="text-[11px] text-gray-500 dark:text-gray-400">{ultima ? 'Porcentaje (el resto)' : 'Porcentaje (%)'}</span>
                      {ultima ? (
                        <input className={`${inputClass} py-1 opacity-70`} value={`${pctsCuotas[i]}%`} disabled />
                      ) : (
                        <DecimalInput
                          className={`${inputClass} py-1`}
                          value={c.porcentaje}
                          onChange={(v) => setCuota(i, { porcentaje: v })}
                        />
                      )}
                    </label>
                  </div>
                  <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-sm">
                    <span className="text-gray-600 dark:text-gray-300">
                      <b>{formatCurrency(calc?.monto ?? 0)}</b> · vence {formatDate(calc?.vencimiento)}
                    </span>
                    <label className="flex items-center gap-1.5 text-xs font-medium text-gray-600 dark:text-gray-300 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={c.cobrado}
                        onChange={(e) =>
                          setCuota(i, { cobrado: e.target.checked, fechaCobro: e.target.checked ? toISODate(new Date()) : undefined })
                        }
                        className="h-4 w-4 accent-emerald-600"
                      />
                      Cobrada{c.cobrado && c.fechaCobro ? ` el ${formatDate(c.fechaCobro)}` : ''}
                    </label>
                  </div>
                </div>
              )
            })}
            <button type="button" onClick={agregarCuota} className="text-sm font-medium text-main-600 hover:text-main-700">
              + Agregar cuota
            </button>
            <p className="text-xs text-gray-500 dark:text-gray-400">
              Los montos salen del % del total: si después corregís el desbaste o la comisión, se recalculan solos.
            </p>
          </div>
        )}
      </div>
    </Drawer>
  )
}

export default VentaFormDrawer
