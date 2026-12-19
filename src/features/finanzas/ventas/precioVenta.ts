// Cálculo del precio de una venta de ganado.
//
// El precio es de la VENTA (lo que se pactó ese día), no del animal: el
// precio por kg general (Precios) es solo una referencia para el capital.
//
// Cómo se vende en la práctica:
//  - Pesaje: se pesa la tropa entera en la balanza (y se divide por la
//    cantidad de animales) o cada animal por separado.
//  - Desbaste: % de kilos que se descuentan del peso de balanza.
//  - Precio: por kilo, por cabeza o un monto total de la liquidación.
//  - Comisión: % que se descuenta del total (consignatario / remate).

export type PrecioModo = 'kilo' | 'cabeza' | 'total'
export type PesajeModo = 'tropa' | 'individual'

export type PrecioVentaConfig = {
  precioModo: PrecioModo
  pesajeModo: PesajeModo
  // Precio/kg (kilo), $ por animal (cabeza) o total de la liquidación (total).
  precio: number
  // Kilos de balanza de toda la tropa (pesaje 'tropa').
  pesoBalanzaKg: number
  desbastePct: number
  comisionPct: number
}

// Animal elegido: en pesaje individual trae su peso de balanza.
export type LineaEntrada = { animalId: string; pesoBalanzaKg: number }

export type LineaCalculada = {
  animalId: string
  pesoKg: number // peso vendido (neto de desbaste)
  precioKg: number // $/kg efectivo de esta línea
  subtotal: number
}

export type PrecioVentaResultado = {
  lineas: LineaCalculada[]
  pesoBalanzaKg: number // total bruto de balanza
  desbasteKg: number
  pesoNetoKg: number
  bruto: number // antes de comisión
  comision: number
  neto: number // lo que se cobra (es el monto de la venta)
  precioKgPromedio: number
}

const redondear = (n: number, dec = 2) => Math.round(n * 10 ** dec) / 10 ** dec
const pct = (n: number) => Math.min(Math.max(Number(n) || 0, 0), 100) / 100

export const calcularPrecioVenta = (cfg: PrecioVentaConfig, entradas: LineaEntrada[]): PrecioVentaResultado => {
  const n = entradas.length
  const factorNeto = 1 - pct(cfg.desbastePct)
  const precio = Number(cfg.precio) || 0

  // Peso bruto de cada animal: el promedio de la tropa o el suyo.
  const brutos =
    cfg.pesajeModo === 'tropa'
      ? entradas.map(() => (n ? (Number(cfg.pesoBalanzaKg) || 0) / n : 0))
      : entradas.map((e) => Number(e.pesoBalanzaKg) || 0)
  const pesoBalanzaKg = brutos.reduce((s, b) => s + b, 0)
  const netos = brutos.map((b) => b * factorNeto)
  const pesoNetoKg = pesoBalanzaKg * factorNeto

  // Subtotal de cada animal según cómo se fijó el precio.
  const subtotales = entradas.map((_, i) => {
    if (cfg.precioModo === 'kilo') return netos[i] * precio
    if (cfg.precioModo === 'cabeza') return precio
    // Total: se reparte según el peso (o en partes iguales si no hay pesos).
    return pesoNetoKg > 0 ? (precio * netos[i]) / pesoNetoKg : n ? precio / n : 0
  })
  const bruto = cfg.precioModo === 'total' ? (n ? precio : 0) : subtotales.reduce((s, x) => s + x, 0)

  const lineas = entradas.map((e, i) => ({
    animalId: e.animalId,
    pesoKg: redondear(netos[i]),
    precioKg: netos[i] > 0 ? redondear(subtotales[i] / netos[i]) : cfg.precioModo === 'kilo' ? precio : 0,
    subtotal: redondear(subtotales[i]),
  }))

  const comision = bruto * pct(cfg.comisionPct)
  return {
    lineas,
    pesoBalanzaKg: redondear(pesoBalanzaKg),
    desbasteKg: redondear(pesoBalanzaKg - pesoNetoKg),
    pesoNetoKg: redondear(pesoNetoKg),
    bruto: redondear(bruto),
    comision: redondear(comision),
    neto: redondear(bruto - comision),
    precioKgPromedio: pesoNetoKg > 0 ? redondear(bruto / pesoNetoKg) : 0,
  }
}
