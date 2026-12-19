import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Archive, Plus } from 'lucide-react'
import { toast } from 'react-toastify'
import { Drawer } from '@features/shared/ui/Drawer'
import { Field, inputClass } from '@features/shared/ui/FormModal'
import { DecimalInput } from '@features/shared/ui/DecimalInput'
import FilterSelect from '@features/shared/ui/FilterSelect'
import { EmptyRow, LoadingRow, Table, Td, Th } from '@features/shared/ui/primitives'
import { formatDate, toISODate } from '@features/shared/lib/format'
import { CATEGORIAS, COLORES, ESTADOS, NOTAS_EDAD, POTREROS, RAZAS, SEXOS, pesoEstimado, puedePrenar } from '../../shared/constants'
import type { Animal } from '../../shared/types'
import { useDuenos } from '../../duenos/useDuenos'
import { fetchVacunacionesByAnimal } from '../../vacunaciones/vacunaciones.api'
import { useArchiveAnimal, useCreateAnimal, useUpdateAnimal } from '../useAnimales'
import { uploadFotos } from '../fotos.api'
import { ColorOptionLabel } from '../../shared/ColorSwatch'
import FotosField from './FotosField'
import { HistorialList } from './HistorialCambios'

const toOpts = (arr: readonly string[]) => arr.map((v) => ({ value: v, label: v }))

type Props = {
  open: boolean
  onClose: () => void
  initial?: Animal | null
  items?: Animal[]
  onNavigate?: (a: Animal) => void
}

const empty: Omit<Animal, 'id'> = {
  caravana: '',
  nombre: '',
  categoria: 'Vaca',
  raza: RAZAS[0],
  sexo: 'Hembra',
  fechaNacimiento: toISODate(new Date()),
  pesoKg: 0,
  color: COLORES[0],
  potrero: POTREROS[0],
  dueno: '',
  estado: 'Activo',
  fechaIngreso: toISODate(new Date()),
  registradaAprovis: false,
  prenada: false,
}

export const AnimalFormDrawer = ({ open, onClose, initial, items, onNavigate }: Props) => {
  const router = useRouter()
  const isEdit = !!initial
  const idx = items && initial ? items.findIndex((x) => x.id === initial.id) : -1
  const canPrev = idx > 0
  const canNext = idx >= 0 && idx < (items?.length ?? 0) - 1
  const [form, setForm] = useState<Omit<Animal, 'id'>>(empty)
  // Fotos elegidas en el alta (se suben cuando el animal ya tiene id).
  const [pendingFotos, setPendingFotos] = useState<File[]>([])
  const qc = useQueryClient()
  const [subiendoFotos, setSubiendoFotos] = useState(false)
  const { mutateAsync: create, isPending: creating } = useCreateAnimal()
  const { mutateAsync: update, isPending: updating } = useUpdateAnimal()
  const { mutateAsync: archive, isPending: archiving } = useArchiveAnimal()
  const { data: duenos } = useDuenos()

  // Historial de vacunaciones de este animal (solo en edición).
  const { data: historial, isLoading: loadingHist } = useQuery({
    queryKey: ['ganaderia.vacunaciones', 'byAnimal', initial?.id],
    queryFn: () => fetchVacunacionesByAnimal(initial!.id),
    enabled: isEdit && open,
  })

  // Prefill al abrir / al cambiar de fila seleccionada.
  useEffect(() => {
    if (open) setForm(initial ? { ...empty, ...initial } : empty)
    setPendingFotos([])
  }, [open, initial])

  const set = (k: keyof typeof form, v: any) => setForm((p) => ({ ...p, [k]: v }))

  // El sexo se deduce de la categoría (Ternero/a es ambiguo → no se toca).
  const sexoPorCategoria: Record<string, 'Hembra' | 'Macho'> = {
    Vaca: 'Hembra',
    Vaquillona: 'Hembra',
    Toro: 'Macho',
    Novillo: 'Macho',
  }
  const setCategoria = (v: string) =>
    setForm((p) => ({
      ...p,
      categoria: v,
      ...(sexoPorCategoria[v] ? { sexo: sexoPorCategoria[v] } : {}),
      // Solo Vaca / Vaquillona pueden quedar marcadas como preñadas.
      ...(puedePrenar(v) ? {} : { prenada: false }),
    }))

  const handleArchive = async () => {
    if (!initial) return
    try {
      await archive(initial.id)
      toast.success('Animal archivado · podés restaurarlo desde la Papelera', { theme: 'colored' })
      onClose()
    } catch {
      toast.error('No se pudo archivar el animal', { theme: 'colored' })
    }
  }

  const handleSubmit = async () => {
    // Las fotos no viajan con el form: se manejan aparte (FotosField / fotos.api).
    const { fotos: _fotos, ...rest } = form
    const data = { ...rest, pesoKg: Number(form.pesoKg) || 0 }
    try {
      if (isEdit) {
        await update({ id: initial!.id, data })
        toast.success('Animal actualizado', { theme: 'colored' })
      } else {
        const creado = await create(data)
        toast.success('Animal registrado', { theme: 'colored' })
        if (pendingFotos.length) {
          setSubiendoFotos(true)
          try {
            await uploadFotos(creado.id, pendingFotos, [])
            qc.invalidateQueries({ queryKey: ['ganaderia.animales'] })
          } catch {
            toast.error('El animal se registró, pero no se pudieron subir las fotos', { theme: 'colored' })
          } finally {
            setSubiendoFotos(false)
          }
        }
      }
      onClose()
    } catch {
      toast.error('Ocurrió un error al guardar el animal', { theme: 'colored' })
    }
  }

  return (
    <Drawer
      open={open}
      title={isEdit ? `Animal · ${initial!.caravana || initial!.nombre || 'sin caravana'}` : 'Nuevo animal'}
      subtitle={isEdit ? `${initial!.categoria} · ${initial!.raza}` : 'Cargá un nuevo animal'}
      onClose={onClose}
      onSubmit={handleSubmit}
      submitting={creating || updating || subiendoFotos}
      submitLabel={isEdit ? 'Guardar cambios' : 'Registrar animal'}
      onPrev={onNavigate && idx > 0 ? () => onNavigate(items![idx - 1]) : undefined}
      onNext={onNavigate && canNext ? () => onNavigate(items![idx + 1]) : undefined}
      canPrev={canPrev}
      canNext={canNext}
      navLabel={idx >= 0 && items ? `${idx + 1} / ${items.length}` : undefined}
      secondaryActions={
        isEdit ? (
          <button
            type="button"
            onClick={handleArchive}
            disabled={archiving}
            className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 dark:border-rose-900 px-3 py-2 text-sm font-medium text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-900/30 disabled:opacity-60"
          >
            <Archive size={16} /> {archiving ? 'Archivando…' : 'Archivar'}
          </button>
        ) : undefined
      }
    >
      <Field label="Caravana (opcional)">
        <input
          className={inputClass}
          value={form.caravana}
          onChange={(e) => set('caravana', e.target.value)}
          placeholder="Si lo dejás vacío, se asigna un código (V-001, V-002…)"
        />
      </Field>
      <Field label="Nombre (opcional)">
        <input className={inputClass} value={form.nombre} onChange={(e) => set('nombre', e.target.value)} />
      </Field>
      <Field label="Categoría">
        <FilterSelect value={form.categoria} onChange={setCategoria} options={toOpts(CATEGORIAS)} />
      </Field>
      <Field label="Sexo">
        <FilterSelect value={form.sexo} onChange={(v) => set('sexo', v)} options={toOpts(SEXOS)} />
      </Field>
      <Field label="Raza">
        <FilterSelect isSearchable value={form.raza} onChange={(v) => set('raza', v)} options={toOpts(RAZAS)} />
      </Field>
      <Field label="Color">
        <FilterSelect
          value={form.color}
          onChange={(v) => set('color', v)}
          options={toOpts(COLORES)}
          formatOptionLabel={(o) => <ColorOptionLabel label={o.label} value={o.value} />}
        />
      </Field>
      <Field label="Peso (kg)">
        <DecimalInput className={inputClass} value={form.pesoKg} onChange={(v) => set('pesoKg', v)} placeholder="Ej: 276,6" />
        {!isEdit && !Number(form.pesoKg) && (
          <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
            Si lo dejás en 0, se estima en ~{pesoEstimado(form.categoria)} kg según la categoría. Lo actualizás cuando lo peses.
          </p>
        )}
      </Field>
      <Field label="Potrero">
        <FilterSelect value={form.potrero} onChange={(v) => set('potrero', v)} options={toOpts(POTREROS)} />
      </Field>
      <Field label="Dueño">
        <FilterSelect
          isSearchable
          value={form.dueno}
          onChange={(v) => set('dueno', v)}
          placeholder="Sin asignar"
          options={(duenos ?? []).map((d) => ({ value: d.nombre, label: d.alias ? `${d.nombre} (${d.alias})` : d.nombre }))}
        />
      </Field>
      <Field label="Fecha de nacimiento">
        <input type="date" className={inputClass} value={form.fechaNacimiento} onChange={(e) => set('fechaNacimiento', e.target.value)} />
      </Field>
      <Field label="Fecha de ingreso">
        <input type="date" className={inputClass} value={form.fechaIngreso} onChange={(e) => set('fechaIngreso', e.target.value)} />
      </Field>
      <Field label="Clasificación de edad">
        <FilterSelect
          value={form.notaEdad || ''}
          onChange={(v) => set('notaEdad', v || undefined)}
          placeholder="Sin clasificar"
          options={[{ value: '', label: 'Sin clasificar' }, ...toOpts(NOTAS_EDAD)]}
        />
      </Field>
      <Field label="Estado">
        {initial?.estado === 'Vendido' ? (
          <>
            <input className={`${inputClass} opacity-70`} value="Vendido" disabled />
            <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
              Se marcó al registrar la venta. Para cambiarlo, editá o archivá la venta en Ventas.
            </p>
          </>
        ) : (
          <>
            <FilterSelect
              value={form.estado}
              onChange={(v) => set('estado', v)}
              options={toOpts(ESTADOS.filter((e) => e !== 'Vendido'))}
            />
            <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
              "Vendido" se pone solo al registrar la venta en Ventas.
            </p>
          </>
        )}
      </Field>
      {puedePrenar(form.categoria) && (
        <Field label="Preñez">
          <FilterSelect
            value={form.prenada ? 'si' : 'no'}
            onChange={(v) => set('prenada', v === 'si')}
            options={[
              { value: 'no', label: 'No preñada' },
              { value: 'si', label: 'Preñada' },
            ]}
          />
        </Field>
      )}
      <Field label="APROVIS">
        <FilterSelect
          value={form.registradaAprovis ? 'si' : 'no'}
          onChange={(v) => set('registradaAprovis', v === 'si')}
          options={[
            { value: 'no', label: 'No registrada' },
            { value: 'si', label: 'Registrada' },
          ]}
        />
      </Field>
      <Field label="Observaciones" full>
        <textarea
          className={inputClass}
          rows={2}
          value={form.observaciones || ''}
          onChange={(e) => set('observaciones', e.target.value)}
        />
      </Field>

      <FotosField
        animalId={initial?.id}
        fotos={initial?.fotos}
        pending={pendingFotos}
        onPendingChange={setPendingFotos}
      />

      {/* Historial de cambios del animal (solo en edición) */}
      {isEdit && (
        <details className="md:col-span-2 mt-2 rounded-lg border border-gray-200 dark:border-gray-700 px-3 py-2">
          <summary className="cursor-pointer text-sm font-semibold text-gray-700 dark:text-gray-200">
            Historial de cambios
            {initial!.updatedAt && (
              <span className="ml-2 font-normal text-gray-400">
                · última edición {formatDate(initial!.updatedAt)}
              </span>
            )}
          </summary>
          <HistorialList animalId={initial!.id} enabled={open} />
        </details>
      )}

      {/* Historial de vacunaciones de esta vaca (solo en edición) */}
      {isEdit && (
        <div className="md:col-span-2 mt-2">
          <div className="mb-2 flex items-center justify-between">
            <h3 className="text-sm font-semibold text-gray-700 dark:text-gray-200">
              Vacunaciones de {initial!.caravana || initial!.nombre || 'este animal'}
            </h3>
            <button
              type="button"
              onClick={() => router.push(`/ganaderia/vacunaciones?nuevoAnimal=${initial!.id}`)}
              className="inline-flex items-center gap-1 rounded-lg bg-main-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-main-700"
            >
              <Plus size={14} /> Registrar vacunación
            </button>
          </div>
          <Table
            head={
              <tr>
                <Th>Vacuna</Th>
                <Th>Aplicación</Th>
                <Th>Próxima dosis</Th>
                <Th>Veterinario</Th>
              </tr>
            }
          >
            {loadingHist ? (
              <LoadingRow colSpan={4} />
            ) : (historial?.length ?? 0) === 0 ? (
              <EmptyRow colSpan={4} label="Esta vaca no tiene vacunaciones registradas" />
            ) : (
              historial!.map((v, i) => (
                <tr
                  key={v.id}
                  onClick={() => router.push(`/ganaderia/vacunaciones?editar=${v.id}`)}
                  className={`cursor-pointer hover:bg-main-50 dark:hover:bg-gray-700/60 ${i % 2 === 1 ? 'bg-slate-50 dark:bg-gray-700/30' : 'bg-white dark:bg-gray-800'}`}
                >
                  <Td className="font-medium">{v.tipoVacunaNombre}</Td>
                  <Td>{formatDate(v.fechaAplicacion)}</Td>
                  <Td>{formatDate(v.proximaFecha)}</Td>
                  <Td>{v.veterinarioNombre}</Td>
                </tr>
              ))
            )}
          </Table>
        </div>
      )}
    </Drawer>
  )
}

export default AnimalFormDrawer
