// Cobro de una venta en cuotas (ej: 30% a 15 días y el resto a 30 días).
//
// Cada cuota guarda su % del total: si después se corrige la venta (desbaste,
// comisión), los montos se recalculan solos. La última cuota es "el resto".
// Una venta sin cuotas es de contado (se considera cobrada).

export type Cobro = {
  id?: string
  porcentaje: number
  monto: number
  vencimiento: string // yyyy-mm-dd
  cobrado: boolean
  fechaCobro?: string
}

// Cuota en el formulario: plazo en días desde la fecha de la venta.
export type CuotaForm = { dias: number; porcentaje: number; cobrado: boolean; fechaCobro?: string }

const DIA = 24 * 60 * 60 * 1000

// Fechas como yyyy-mm-dd en UTC, para que no se corra el día por el huso horario.
export const sumarDias = (fecha: string, dias: number): string => {
  const t = Date.parse(`${fecha}T00:00:00Z`)
  if (Number.isNaN(t)) return fecha
  return new Date(t + Math.round(Number(dias) || 0) * DIA).toISOString().slice(0, 10)
}

export const diasEntre = (desde: string, hasta: string): number => {
  const a = Date.parse(`${desde}T00:00:00Z`)
  const b = Date.parse(`${hasta}T00:00:00Z`)
  return Number.isNaN(a) || Number.isNaN(b) ? 0 : Math.round((b - a) / DIA)
}

const redondear = (n: number) => Math.round(n * 100) / 100

// % de cada cuota: la última es el resto hasta 100.
export const porcentajesEfectivos = (cuotas: CuotaForm[]): number[] => {
  if (!cuotas.length) return []
  const previas = cuotas.slice(0, -1).map((c) => Math.max(Number(c.porcentaje) || 0, 0))
  const resto = redondear(100 - previas.reduce((s, p) => s + p, 0))
  return [...previas, resto]
}

// Cuotas listas para guardar: vencimiento y monto. Los montos suman el total
// exacto (la diferencia de redondeo va a la última).
export const calcularCobros = (total: number, fechaVenta: string, cuotas: CuotaForm[]): Cobro[] => {
  const pcts = porcentajesEfectivos(cuotas)
  let acumulado = 0
  return cuotas.map((c, i) => {
    const ultimo = i === cuotas.length - 1
    const monto = ultimo ? redondear(total - acumulado) : redondear((total * pcts[i]) / 100)
    acumulado += monto
    return {
      porcentaje: pcts[i],
      monto,
      vencimiento: sumarDias(fechaVenta, c.dias),
      cobrado: c.cobrado,
      fechaCobro: c.cobrado ? c.fechaCobro : undefined,
    }
  })
}

// Error de validación de las cuotas, o null si están bien.
export const validarCuotas = (cuotas: CuotaForm[]): string | null => {
  if (!cuotas.length) return null
  const pcts = porcentajesEfectivos(cuotas)
  if (pcts.slice(0, -1).some((p) => p <= 0)) return 'Cada cuota tiene que tener un porcentaje mayor a 0'
  if (pcts[pcts.length - 1] <= 0) return 'Los porcentajes de las cuotas suman más de 100%'
  if (cuotas.some((c) => (Number(c.dias) || 0) < 0)) return 'Los días de cada cuota no pueden ser negativos'
  return null
}

export type EstadoCobro = 'contado' | 'cobrado' | 'pendiente' | 'vencido'

export type ResumenCobro = {
  estado: EstadoCobro
  cobrado: number
  pendiente: number
  proximo?: Cobro // próxima cuota sin cobrar
}

export const resumenCobro = (cobros: Cobro[] | undefined, hoy: string): ResumenCobro => {
  if (!cobros?.length) return { estado: 'contado', cobrado: 0, pendiente: 0 }
  const pendientes = cobros.filter((c) => !c.cobrado).sort((a, b) => a.vencimiento.localeCompare(b.vencimiento))
  const cobrado = cobros.filter((c) => c.cobrado).reduce((s, c) => s + c.monto, 0)
  const pendiente = pendientes.reduce((s, c) => s + c.monto, 0)
  if (!pendientes.length) return { estado: 'cobrado', cobrado, pendiente: 0 }
  const proximo = pendientes[0]
  return { estado: proximo.vencimiento < hoy ? 'vencido' : 'pendiente', cobrado, pendiente, proximo }
}
