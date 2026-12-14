import { useCallback, useEffect, useMemo, useState } from 'react'
import { useDebounce } from 'use-debounce'
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { Camera, Printer, RotateCcw, Trash2 } from 'lucide-react'
import { toast } from 'react-toastify'
import PageHeader from '@features/shared/ui/PageHeader'
import { Badge, ModuleScreen, Panel, PrimaryButton, ScrollArea, SearchInput } from '@features/shared/ui/primitives'
import FilterSelect from '@features/shared/ui/FilterSelect'
import { Column, ColumnsToggle, DataTable, useColumnVisibility } from '@features/shared/ui/DataTable'
import { TrashToggle } from '@features/shared/ui/TrashToggle'
import ConfirmDialog from '@features/shared/ui/ConfirmDialog'
import { useListQuery } from '@features/shared/hooks/useListQuery'
import { useListMode } from '@features/shared/hooks/useListMode'
import { InfiniteFooter, ModeToggle, Pagination } from '@features/shared/ui/ListControls'
import { formatCurrency, formatDate } from '@features/shared/lib/format'
import { DateRangeInputs, FilterField, FiltersBar } from '@features/shared/ui/FiltersBar'
import { CATEGORIAS, ESTADOS, NOTAS_EDAD, SEXOS, puedePrenar } from '../../shared/constants'
import type { Animal, EstadoAnimal } from '../../shared/types'
import { useDuenos } from '../../duenos/useDuenos'
import { usePrecios } from '../../precios/usePrecios'
import { type FiltroAprovis, type FiltroCaravana, type FiltroPrenez, SIN_DUENO, fetchAllAnimales, fetchAnimalesArchivedPage, fetchAnimalesPage } from '../animales.api'
import { usePurgeAnimal, useRestoreAnimal } from '../useAnimales'
import { signFotoUrls, thumbPath } from '../fotos.api'
import AnimalFormDrawer from './AnimalFormDrawer'
import AnimalesPrintReport from './AnimalesPrintReport'
import { UltimaEdicionCell } from './HistorialCambios'

const PAGE_SIZE = 15

const estadoTone: Record<EstadoAnimal, 'green' | 'gray' | 'red' | 'amber'> = {
  Activo: 'green',
  Vendido: 'gray',
  Muerto: 'red',
  Perdido: 'amber',
}

const buildColumns = (
  precioDe: (cat: string) => number,
  thumbUrls: Record<string, string>
): Column<Animal>[] => [
  {
    key: 'foto',
    label: 'Foto',
    render: (a) => {
      const url = a.fotos?.[0] ? thumbUrls[thumbPath(a.fotos[0])] : undefined
      return url ? (
        <img src={url} alt="" className="h-9 w-9 rounded-md object-cover" loading="lazy" />
      ) : (
        <span className="flex h-9 w-9 items-center justify-center rounded-md bg-gray-100 dark:bg-gray-700 text-gray-300 dark:text-gray-500">
          <Camera size={14} />
        </span>
      )
    },
  },
  { key: 'caravana', label: 'Caravana', hideable: false, className: 'font-semibold', render: (a) => a.caravana || '—' },
  { key: 'nombre', label: 'Nombre', truncate: true, render: (a) => a.nombre || '-' },
  { key: 'categoria', label: 'Categoría', render: (a) => a.categoria },
  { key: 'raza', label: 'Raza', render: (a) => a.raza },
  { key: 'sexo', label: 'Sexo', render: (a) => a.sexo },
  { key: 'notaEdad', label: 'Edad', render: (a) => a.notaEdad || '—' },
  { key: 'peso', label: 'Peso', render: (a) => `${a.pesoKg} kg` },
  { key: 'valor', label: 'Valor', className: 'font-medium', render: (a) => formatCurrency(a.pesoKg * precioDe(a.categoria)) },
  { key: 'potrero', label: 'Potrero', render: (a) => a.potrero },
  { key: 'dueno', label: 'Dueño', render: (a) => a.dueno || '-' },
  { key: 'ingreso', label: 'Ingreso', render: (a) => formatDate(a.fechaIngreso) },
  {
    key: 'editado',
    label: 'Últ. edición',
    render: (a) => <UltimaEdicionCell animalId={a.id} fecha={a.updatedAt} />,
  },
  {
    key: 'prenez',
    label: 'Preñez',
    render: (a) =>
      !puedePrenar(a.categoria) ? '—' : a.prenada ? <Badge tone="green">Preñada</Badge> : <Badge tone="gray">No preñada</Badge>,
  },
  {
    key: 'aprovis',
    label: 'APROVIS',
    render: (a) =>
      a.registradaAprovis ? <Badge tone="blue">Registrada</Badge> : <Badge tone="gray">No registrada</Badge>,
  },
  { key: 'estado', label: 'Estado', render: (a) => <Badge tone={estadoTone[a.estado]}>{a.estado}</Badge> },
]

export const AnimalesView = () => {
  const [search, setSearch] = useState('')
  const [debounced] = useDebounce(search, 300)
  const [categoria, setCategoria] = useState('')
  const [sexo, setSexo] = useState('')
  const [estado, setEstado] = useState('')
  const [notaEdad, setNotaEdad] = useState('')
  const [caravana, setCaravana] = useState<FiltroCaravana | ''>('')
  const [aprovis, setAprovis] = useState<FiltroAprovis | ''>('')
  const [prenez, setPrenez] = useState<FiltroPrenez | ''>('')
  const [dueno, setDueno] = useState('')
  const [dateFrom, setDateFrom] = useState('')
  const [dateTo, setDateTo] = useState('')
  const { mode, setMode } = useListMode()
  const { data: duenos } = useDuenos()
  const { data: precios } = usePrecios()
  const [view, setView] = useState<'activos' | 'papelera'>('activos')
  const [purgeTarget, setPurgeTarget] = useState<Animal | null>(null)
  const { mutateAsync: restore } = useRestoreAnimal()
  const { mutateAsync: purge, isPending: purging } = usePurgeAnimal()
  const isTrash = view === 'papelera'

  const handleRestore = async (a: Animal) => {
    try {
      await restore(a.id)
      toast.success(`${a.caravana} restaurado`, { theme: 'colored' })
    } catch {
      toast.error('No se pudo restaurar', { theme: 'colored' })
    }
  }

  const handlePurge = async () => {
    if (!purgeTarget) return
    try {
      await purge(purgeTarget.id)
      toast.success('Eliminado definitivamente', { theme: 'colored' })
      setPurgeTarget(null)
    } catch {
      toast.error('No se pudo eliminar', { theme: 'colored' })
    }
  }

  const precioDe = useCallback(
    (cat: string) => precios?.find((p) => p.categoria === cat)?.precioKg ?? 0,
    [precios]
  )

  const [page, setPage] = useState(1)
  const [drawerOpen, setDrawerOpen] = useState(false)
  const [selected, setSelected] = useState<Animal | null>(null)
  const { isVisible, toggle } = useColumnVisibility()

  const filters = useMemo(
    () => ({ search: debounced, categoria, sexo, estado, notaEdad, caravana: caravana || undefined, aprovis: aprovis || undefined, prenez: prenez || undefined, dueno, dateFrom: dateFrom || undefined, dateTo: dateTo || undefined }),
    [debounced, categoria, sexo, estado, notaEdad, caravana, aprovis, prenez, dueno, dateFrom, dateTo]
  )
  useEffect(() => setPage(1), [filters, mode, view])

  const chips = useMemo(() => {
    const c: { key: string; label: string; onClear: () => void }[] = []
    if (categoria) c.push({ key: 'cat', label: categoria, onClear: () => setCategoria('') })
    if (sexo) c.push({ key: 'sex', label: sexo, onClear: () => setSexo('') })
    if (estado) c.push({ key: 'est', label: estado, onClear: () => setEstado('') })
    if (notaEdad) c.push({ key: 'ned', label: notaEdad, onClear: () => setNotaEdad('') })
    if (caravana) c.push({ key: 'car', label: caravana === 'sin' ? 'Sin caravana' : 'Con caravana', onClear: () => setCaravana('') })
    if (aprovis) c.push({ key: 'apr', label: aprovis === 'si' ? 'Registrada en APROVIS' : 'No registrada en APROVIS', onClear: () => setAprovis('') })
    if (prenez) c.push({ key: 'pre', label: prenez === 'si' ? 'Preñadas' : 'No preñadas', onClear: () => setPrenez('') })
    if (dueno) c.push({ key: 'due', label: dueno === SIN_DUENO ? 'Sin dueño' : `Dueño: ${dueno}`, onClear: () => setDueno('') })
    if (dateFrom || dateTo) c.push({ key: 'fec', label: `Ingreso: ${dateFrom || '…'} → ${dateTo || '…'}`, onClear: () => { setDateFrom(''); setDateTo('') } })
    return c
  }, [categoria, sexo, estado, notaEdad, caravana, aprovis, prenez, dueno, dateFrom, dateTo])

  // ----- Impresión: trae todos los animales filtrados y abre el diálogo del navegador.
  const [printData, setPrintData] = useState<Animal[] | null>(null)
  const [loadingPrint, setLoadingPrint] = useState(false)

  const handlePrint = async () => {
    setLoadingPrint(true)
    try {
      setPrintData(await fetchAllAnimales(filters))
    } catch {
      toast.error('No se pudo generar el listado', { theme: 'colored' })
    } finally {
      setLoadingPrint(false)
    }
  }

  // Con el reporte ya montado se abre el diálogo; al cerrarlo se desmonta.
  useEffect(() => {
    if (!printData) return
    const clear = () => setPrintData(null)
    window.addEventListener('afterprint', clear)
    const t = setTimeout(() => window.print(), 50)
    return () => {
      clearTimeout(t)
      window.removeEventListener('afterprint', clear)
    }
  }, [printData])

  const filtrosImpresion = [...(debounced ? [`Búsqueda: "${debounced}"`] : []), ...chips.map((c) => c.label)]

  const clearAll = () => { setCategoria(''); setSexo(''); setEstado(''); setNotaEdad(''); setCaravana(''); setAprovis(''); setPrenez(''); setDueno(''); setDateFrom(''); setDateTo('') }

  const list = useListQuery<Animal>({
    key: ['ganaderia.animales', view, filters],
    fetcher: (p, ps) =>
      isTrash ? fetchAnimalesArchivedPage(filters, p, ps) : fetchAnimalesPage(filters, p, ps),
    mode,
    page,
    pageSize: PAGE_SIZE,
  })

  // Miniaturas de la primera foto de cada fila visible (un solo pedido de links).
  const thumbPaths = useMemo(
    () => list.rows.flatMap((a) => (a.fotos?.[0] ? [thumbPath(a.fotos[0])] : [])),
    [list.rows]
  )
  const { data: thumbUrls } = useQuery({
    queryKey: ['ganaderia.animales.thumbs', thumbPaths],
    queryFn: () => signFotoUrls(thumbPaths),
    enabled: thumbPaths.length > 0,
    staleTime: 50 * 60 * 1000,
    placeholderData: keepPreviousData,
  })

  const columns = useMemo(() => {
    const cols = buildColumns(precioDe, thumbUrls ?? {})
    if (!isTrash) return cols
    // En papelera: acciones de restaurar / eliminar definitivo.
    const acciones: Column<Animal> = {
      key: 'acciones',
      label: 'Acciones',
      hideable: false,
      render: (a) => (
        <div className="flex items-center gap-2" onClick={(e) => e.stopPropagation()}>
          <button
            type="button"
            onClick={() => handleRestore(a)}
            className="inline-flex items-center gap-1 rounded-md border border-emerald-200 dark:border-emerald-900 px-2.5 py-1 text-xs font-medium text-emerald-600 hover:bg-emerald-50 dark:hover:bg-emerald-900/30"
          >
            <RotateCcw size={13} /> Restaurar
          </button>
          <button
            type="button"
            onClick={() => setPurgeTarget(a)}
            className="inline-flex items-center gap-1 rounded-md border border-rose-200 dark:border-rose-900 px-2.5 py-1 text-xs font-medium text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-900/30"
          >
            <Trash2 size={13} /> Eliminar
          </button>
        </div>
      ),
    }
    return [...cols, acciones]
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [precioDe, isTrash, thumbUrls])

  const hasFilters = !!(debounced || categoria || sexo || estado || notaEdad || caravana || aprovis || prenez || dueno || dateFrom || dateTo)

  // Mensaje/acción del estado vacío según contexto.
  const emptyState = isTrash
    ? { label: 'La papelera está vacía', description: 'Lo que archives va a aparecer acá y vas a poder restaurarlo.' }
    : hasFilters
    ? { label: 'Sin resultados', description: 'No hay animales que coincidan con la búsqueda o los filtros.' }
    : {
        label: 'Todavía no hay animales',
        description: 'Cargá tu primer animal para empezar a llevar el control de la hacienda.',
        action: <PrimaryButton onClick={() => openCreate()}>Cargar primer animal</PrimaryButton>,
      }

  const openCreate = () => {
    setSelected(null)
    setDrawerOpen(true)
  }
  const openEdit = (a: Animal) => {
    setSelected(a)
    setDrawerOpen(true)
  }

  return (
    <ModuleScreen>
      <PageHeader
        section="GANADERÍA"
        title="Animales"
        actions={
          <div className="flex flex-wrap items-center justify-end gap-2">
            <TrashToggle view={view} onChange={setView} />
            {!isTrash && (
              <button
                type="button"
                onClick={handlePrint}
                disabled={loadingPrint}
                title="Imprimir listado por dueño (respeta filtros y columnas visibles)"
                className="inline-flex shrink-0 items-center gap-2 whitespace-nowrap rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-900 px-3 sm:px-4 py-2 text-sm font-semibold text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-800 disabled:opacity-60"
              >
                <Printer size={16} />
                <span className="hidden sm:inline">{loadingPrint ? 'Preparando…' : 'Imprimir'}</span>
              </button>
            )}
            {!isTrash && <PrimaryButton onClick={openCreate}>Nuevo animal</PrimaryButton>}
          </div>
        }
      />

      <ScrollArea>
        <Panel className="p-2.5 sm:p-4 flex flex-1 flex-col min-h-0">
          <FiltersBar
            search={search}
            onSearch={setSearch}
            searchPlaceholder="Buscar caravana, nombre o raza…"
            chips={chips}
            onClearAll={clearAll}
            right={
              <>
                <ModeToggle mode={mode} onChange={setMode} />
                <ColumnsToggle columns={columns} isVisible={isVisible} toggle={toggle} />
              </>
            }
          >
            <FilterField label="Categoría">
              <FilterSelect
                value={categoria}
                onChange={setCategoria}
                placeholder="Todas"
                options={[{ value: '', label: 'Todas las categorías' }, ...CATEGORIAS.map((c) => ({ value: c, label: c }))]}
              />
            </FilterField>
            <FilterField label="Sexo">
              <FilterSelect
                value={sexo}
                onChange={setSexo}
                placeholder="Todos"
                options={[{ value: '', label: 'Todos los sexos' }, ...SEXOS.map((s) => ({ value: s, label: s }))]}
              />
            </FilterField>
            <FilterField label="Estado">
              <FilterSelect
                value={estado}
                onChange={setEstado}
                placeholder="Todos"
                options={[{ value: '', label: 'Todos los estados' }, ...ESTADOS.map((s) => ({ value: s, label: s }))]}
              />
            </FilterField>
            <FilterField label="Edad">
              <FilterSelect
                value={notaEdad}
                onChange={setNotaEdad}
                placeholder="Todas"
                options={[{ value: '', label: 'Todas' }, ...NOTAS_EDAD.map((n) => ({ value: n, label: n }))]}
              />
            </FilterField>
            <FilterField label="Caravana">
              <FilterSelect
                value={caravana}
                onChange={(v) => setCaravana(v as FiltroCaravana | '')}
                placeholder="Todas"
                options={[
                  { value: '', label: 'Todas' },
                  { value: 'con', label: 'Con caravana' },
                  { value: 'sin', label: 'Sin caravana (o código V-###)' },
                ]}
              />
            </FilterField>
            <FilterField label="Preñez">
              <FilterSelect
                value={prenez}
                onChange={(v) => setPrenez(v as FiltroPrenez | '')}
                placeholder="Todas"
                options={[
                  { value: '', label: 'Todas' },
                  { value: 'si', label: 'Preñadas' },
                  { value: 'no', label: 'No preñadas' },
                ]}
              />
            </FilterField>
            <FilterField label="APROVIS">
              <FilterSelect
                value={aprovis}
                onChange={(v) => setAprovis(v as FiltroAprovis | '')}
                placeholder="Todas"
                options={[
                  { value: '', label: 'Todas' },
                  { value: 'si', label: 'Registradas' },
                  { value: 'no', label: 'No registradas' },
                ]}
              />
            </FilterField>
            <FilterField label="Dueño">
              <FilterSelect
                isSearchable
                value={dueno}
                onChange={setDueno}
                placeholder="Todos"
                options={[
                  { value: '', label: 'Todos los dueños' },
                  { value: SIN_DUENO, label: '⚠️ Sin dueño' },
                  ...(duenos ?? []).map((d) => ({ value: d.nombre, label: d.nombre })),
                ]}
              />
            </FilterField>
            <FilterField label="Ingreso">
              <DateRangeInputs from={dateFrom} to={dateTo} onFrom={setDateFrom} onTo={setDateTo} />
            </FilterField>
          </FiltersBar>

          <DataTable
            columns={columns}
            rows={list.rows}
            rowKey={(a) => a.id}
            isLoading={list.isLoading}
            emptyLabel={emptyState.label}
            emptyIcon="🐄"
            emptyDescription={emptyState.description}
            emptyAction={emptyState.action}
            isVisible={isVisible}
            onRowClick={isTrash ? undefined : openEdit}
            selectedKey={!isTrash && drawerOpen ? selected?.id : null}
            loadingMore={mode === 'infinite' && list.isFetchingNext}
            onReachEnd={
              mode === 'infinite' && list.hasNext && !list.isFetchingNext ? list.fetchNext : undefined
            }
          />

          {mode === 'paged' ? (
            <Pagination page={page} pageSize={PAGE_SIZE} total={list.total} onPage={setPage} />
          ) : (
            <InfiniteFooter
              shown={list.rows.length}
              total={list.total}
              isFetchingNext={list.isFetchingNext}
              hasNext={list.hasNext}
            />
          )}
        </Panel>
      </ScrollArea>

      <AnimalFormDrawer
        open={drawerOpen}
        initial={selected}
        items={list.rows}
        onNavigate={setSelected}
        onClose={() => setDrawerOpen(false)}
      />

      {printData && (
        <AnimalesPrintReport
          animales={printData}
          precioDe={precioDe}
          filtros={filtrosImpresion}
          isVisible={isVisible}
        />
      )}

      <ConfirmDialog
        open={!!purgeTarget}
        title="Eliminar definitivamente"
        message={
          <>
            Vas a eliminar <b>{purgeTarget?.caravana}</b> de forma permanente. Esta acción no se
            puede deshacer y se perderá su historial de vacunaciones.
          </>
        }
        confirmLabel="Eliminar definitivo"
        loading={purging}
        onConfirm={handlePurge}
        onClose={() => setPurgeTarget(null)}
      />
    </ModuleScreen>
  )
}

export default AnimalesView
