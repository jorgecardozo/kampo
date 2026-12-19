import { calcularPrecioVenta, type PrecioVentaConfig } from './precioVenta'

const seis = Array.from({ length: 6 }, (_, i) => ({ animalId: `a${i}`, pesoBalanzaKg: 0 }))
const base: PrecioVentaConfig = {
  precioModo: 'kilo',
  pesajeModo: 'tropa',
  precio: 4500,
  pesoBalanzaKg: 1660,
  desbastePct: 0,
  comisionPct: 0,
}

describe('calcularPrecioVenta', () => {
  it('tropa pesada junta: reparte el promedio por animal (venta real de 6 novillos)', () => {
    const r = calcularPrecioVenta(base, seis)
    expect(r.lineas[0].pesoKg).toBe(276.67)
    expect(r.pesoNetoKg).toBe(1660)
    expect(r.bruto).toBe(1660 * 4500)
    expect(r.neto).toBe(1660 * 4500)
  })

  it('descuenta el desbaste de los kilos y la comisión del total', () => {
    const r = calcularPrecioVenta({ ...base, desbastePct: 3, comisionPct: 2 }, seis)
    expect(r.desbasteKg).toBe(49.8)
    expect(r.pesoNetoKg).toBe(1610.2)
    expect(r.bruto).toBe(1610.2 * 4500)
    expect(r.comision).toBe(144918)
    expect(r.neto).toBe(1610.2 * 4500 - 144918)
  })

  it('por cabeza: cada animal vale lo mismo', () => {
    const r = calcularPrecioVenta({ ...base, precioModo: 'cabeza', precio: 1_200_000 }, seis)
    expect(r.bruto).toBe(7_200_000)
    expect(r.lineas.every((l) => l.subtotal === 1_200_000)).toBe(true)
  })

  it('monto total: lo reparte según el peso de cada animal', () => {
    const r = calcularPrecioVenta(
      { ...base, precioModo: 'total', pesajeModo: 'individual', precio: 900_000 },
      [
        { animalId: 'a', pesoBalanzaKg: 200 },
        { animalId: 'b', pesoBalanzaKg: 400 },
      ]
    )
    expect(r.bruto).toBe(900_000)
    expect(r.lineas.map((l) => l.subtotal)).toEqual([300_000, 600_000])
    expect(r.precioKgPromedio).toBe(1500)
  })

  it('pesaje individual por kilo usa el peso de cada uno', () => {
    const r = calcularPrecioVenta({ ...base, pesajeModo: 'individual', precio: 1000 }, [
      { animalId: 'a', pesoBalanzaKg: 250.5 },
      { animalId: 'b', pesoBalanzaKg: 300 },
    ])
    expect(r.pesoBalanzaKg).toBe(550.5)
    expect(r.bruto).toBe(550500)
  })

  it('sin animales no suma nada', () => {
    const r = calcularPrecioVenta({ ...base, precioModo: 'total', precio: 500 }, [])
    expect(r.bruto).toBe(0)
    expect(r.lineas).toEqual([])
  })
})
