import { useEffect, useState } from 'react'
import { toast } from 'react-toastify'
import { Drawer } from '@features/shared/ui/Drawer'
import { ArchiveButton } from '@features/shared/ui/trash'
import { Field, inputClass } from '@features/shared/ui/FormModal'
import { DecimalInput } from '@features/shared/ui/DecimalInput'
import FilterSelect from '@features/shared/ui/FilterSelect'
import { formatDate, toISODate } from '@features/shared/lib/format'

const toOpts = (arr: readonly string[]) => arr.map((v) => ({ value: v, label: v }))
import { CAMPOS, MEDIOS_PAGO, PROVEEDORES, RESPONSABLES } from '../../shared/constants'
import type { Gasto } from '../../shared/types'
import { useCategorias, useCreateCategoriasIniciales } from '../../categorias/useCategorias'
import { GastoInput } from '../gastos.api'
import { useArchiveGasto, useCreateGasto, useUpdateGasto } from '../useGastos'

type Props = {
  open: boolean
  onClose: () => void
  initial?: Gasto | null
  items?: Gasto[]
  onNavigate?: (g: Gasto) => void
}

const emptyInput = (): GastoInput => ({
  fecha: toISODate(new Date()),
  categoriaId: '',
  descripcion: '',
  monto: 0,
  proveedor: '',
  medioPago: MEDIOS_PAGO[0],
  campo: CAMPOS[0],
  responsable: RESPONSABLES[0],
})

export const GastoFormDrawer = ({ open, onClose, initial, items, onNavigate }: Props) => {
  const isEdit = !!initial
  const idx = items && initial ? items.findIndex((x) => x.id === initial.id) : -1
  const canPrev = idx > 0
  const canNext = idx >= 0 && idx < (items?.length ?? 0) - 1
  const [form, setForm] = useState<GastoInput>(emptyInput())
  // Errores de validación que se muestran debajo de cada campo.
  const [errors, setErrors] = useState<{ categoriaId?: string; descripcion?: string }>({})
  const { data: categorias, isLoading: loadingCategorias } = useCategorias()
  const { mutateAsync: crearIniciales, isPending: creandoIniciales } = useCreateCategoriasIniciales()
  const sinCategorias = !loadingCategorias && (categorias?.length ?? 0) === 0

  const handleCrearIniciales = async () => {
    try {
      await crearIniciales()
      toast.success('Categorías cargadas · ya podés elegir una', { theme: 'colored' })
    } catch {
      toast.error('No se pudieron cargar las categorías', { theme: 'colored' })
    }
  }
  const { mutateAsync: create, isPending: creating } = useCreateGasto()
  const { mutateAsync: update, isPending: updating } = useUpdateGasto()
  const { mutateAsync: archive, isPending: archiving } = useArchiveGasto()

  useEffect(() => {
    if (!open) return
    setForm(
      initial
        ? {
            fecha: initial.fecha,
            categoriaId: initial.categoriaId,
            descripcion: initial.descripcion,
            monto: initial.monto,
            proveedor: initial.proveedor,
            medioPago: initial.medioPago,
            campo: initial.campo,
            responsable: initial.responsable,
          }
        : emptyInput()
    )
    setErrors({})
  }, [open, initial])

  const set = (k: keyof GastoInput, v: any) => {
    setForm((p) => ({ ...p, [k]: v }))
    setErrors((e) => (k in e ? { ...e, [k]: undefined } : e))
  }

  const handleArchive = async () => {
    if (!isEdit) return
    try {
      await archive(initial!.id)
      toast.success('Gasto archivado · está en la Papelera', { theme: 'colored' })
      onClose()
    } catch {
      toast.error('No se pudo archivar el gasto', { theme: 'colored' })
    }
  }

  const handleSubmit = async () => {
    const nuevos = {
      categoriaId: form.categoriaId ? undefined : 'Elegí una categoría',
      descripcion: form.descripcion.trim() ? undefined : 'La descripción es obligatoria',
    }
    if (nuevos.categoriaId || nuevos.descripcion) {
      setErrors(nuevos)
      toast.error('Faltan completar campos obligatorios', { theme: 'colored' })
      return
    }
    const data = { ...form, monto: Number(form.monto) || 0 }
    try {
      if (isEdit) {
        await update({ id: initial!.id, data })
        toast.success('Gasto actualizado', { theme: 'colored' })
      } else {
        await create(data)
        toast.success('Gasto registrado', { theme: 'colored' })
      }
      onClose()
    } catch {
      toast.error('Ocurrió un error al guardar el gasto', { theme: 'colored' })
    }
  }

  return (
    <Drawer
      open={open}
      title={isEdit ? `Gasto · ${initial!.descripcion}` : 'Registrar gasto'}
      subtitle={isEdit ? `${formatDate(initial!.fecha)} · ${initial!.campo}` : 'Cargá un nuevo gasto'}
      onClose={onClose}
      onSubmit={handleSubmit}
      submitting={creating || updating}
      submitLabel={isEdit ? 'Guardar cambios' : 'Registrar gasto'}
      onPrev={onNavigate && canPrev ? () => onNavigate(items![idx - 1]) : undefined}
      onNext={onNavigate && canNext ? () => onNavigate(items![idx + 1]) : undefined}
      canPrev={canPrev}
      canNext={canNext}
      navLabel={idx >= 0 && items ? `${idx + 1} / ${items.length}` : undefined}
      secondaryActions={isEdit ? <ArchiveButton onClick={handleArchive} pending={archiving} /> : undefined}
    >
      <Field label="Fecha">
        <input type="date" className={inputClass} value={form.fecha} onChange={(e) => set('fecha', e.target.value)} />
      </Field>
      <Field label="Categoría *">
        <FilterSelect
          isSearchable
          value={form.categoriaId}
          onChange={(v) => set('categoriaId', v)}
          placeholder="Seleccionar…"
          invalid={!!errors.categoriaId}
          options={(categorias ?? []).map((c) => ({ value: c.id, label: c.nombre }))}
        />
        {errors.categoriaId && <p className="mt-1 text-xs font-medium text-rose-500">{errors.categoriaId}</p>}
        {sinCategorias ? (
          <div className="mt-2 rounded-lg border border-amber-200 dark:border-amber-900 bg-amber-50 dark:bg-amber-900/20 p-2.5 text-xs text-amber-800 dark:text-amber-200">
            Todavía no tenés categorías. Las categorías agrupan los gastos (por ejemplo, las
            caravanas van en <b>Caravanas y trámites</b>).
            <button
              type="button"
              onClick={handleCrearIniciales}
              disabled={creandoIniciales}
              className="mt-2 block rounded-md bg-main-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-main-700 disabled:opacity-60"
            >
              {creandoIniciales ? 'Cargando…' : 'Cargar categorías sugeridas'}
            </button>
          </div>
        ) : (
          <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
            Agrupa el gasto. Las caravanas y pagos a APROVIS / SENASA van en "Caravanas y trámites".
          </p>
        )}
      </Field>
      <Field label="Descripción *" full>
        <input
          className={`${inputClass} ${errors.descripcion ? 'border-rose-500 dark:border-rose-500' : ''}`}
          value={form.descripcion}
          onChange={(e) => set('descripcion', e.target.value)}
          placeholder="Ej: Caravanas para terneros"
        />
        {errors.descripcion && <p className="mt-1 text-xs font-medium text-rose-500">{errors.descripcion}</p>}
      </Field>
      <Field label="Monto ($)">
        <DecimalInput className={inputClass} value={form.monto} onChange={(v) => set('monto', v)} />
      </Field>
      <Field label="Medio de pago">
        <FilterSelect value={form.medioPago} onChange={(v) => set('medioPago', v)} options={toOpts(MEDIOS_PAGO)} />
      </Field>
      <Field label="Proveedor">
        <FilterSelect
          isSearchable
          value={form.proveedor}
          onChange={(v) => set('proveedor', v)}
          placeholder="Sin proveedor"
          options={[{ value: '', label: 'Sin proveedor' }, ...toOpts(PROVEEDORES)]}
        />
      </Field>
      <Field label="Campo / Potrero">
        <FilterSelect value={form.campo} onChange={(v) => set('campo', v)} options={toOpts(CAMPOS)} />
      </Field>
      <Field label="Responsable">
        <FilterSelect value={form.responsable} onChange={(v) => set('responsable', v)} options={toOpts(RESPONSABLES)} />
      </Field>
    </Drawer>
  )
}

export default GastoFormDrawer
