import { calcularCobros, diasEntre, resumenCobro, sumarDias, validarCuotas } from './cobros'

describe('cobros en cuotas', () => {
  it('30% a 15 días y el resto a 30 (venta real)', () => {
    const c = calcularCobros(7_470_000, '2026-12-18', [
      { dias: 15, porcentaje: 30, cobrado: false },
      { dias: 30, porcentaje: 0, cobrado: false },
    ])
    expect(c.map((x) => x.vencimiento)).toEqual(['2027-01-02', '2027-01-17'])
    expect(c.map((x) => x.porcentaje)).toEqual([30, 70])
    expect(c.map((x) => x.monto)).toEqual([2_241_000, 5_229_000])
  })

  it('los montos suman el total exacto aunque haya redondeo', () => {
    const c = calcularCobros(100, '2026-01-01', [
      { dias: 10, porcentaje: 33.33, cobrado: false },
      { dias: 20, porcentaje: 33.33, cobrado: false },
      { dias: 30, porcentaje: 0, cobrado: false },
    ])
    expect(c.reduce((s, x) => s + x.monto, 0)).toBeCloseTo(100, 10)
  })

  it('cuenta los días sin correrse por el huso horario ni el cambio de año', () => {
    expect(sumarDias('2026-12-31', 1)).toBe('2027-01-01')
    expect(diasEntre('2026-12-18', '2027-01-17')).toBe(30)
  })

  it('valida porcentajes', () => {
    expect(validarCuotas([{ dias: 15, porcentaje: 120, cobrado: false }, { dias: 30, porcentaje: 0, cobrado: false }])).toMatch(/más de 100/)
    expect(validarCuotas([{ dias: 15, porcentaje: 0, cobrado: false }, { dias: 30, porcentaje: 0, cobrado: false }])).toMatch(/mayor a 0/)
    expect(validarCuotas([{ dias: 15, porcentaje: 30, cobrado: false }, { dias: 30, porcentaje: 0, cobrado: false }])).toBeNull()
  })

  it('resume qué falta cobrar y si está vencido', () => {
    const c = calcularCobros(1000, '2026-12-18', [
      { dias: 15, porcentaje: 30, cobrado: true },
      { dias: 30, porcentaje: 0, cobrado: false },
    ])
    expect(resumenCobro(c, '2027-01-10')).toMatchObject({ estado: 'pendiente', cobrado: 300, pendiente: 700 })
    expect(resumenCobro(c, '2027-01-20').estado).toBe('vencido')
    expect(resumenCobro([], '2027-01-20').estado).toBe('contado')
    expect(resumenCobro(c.map((x) => ({ ...x, cobrado: true })), '2027-01-20').estado).toBe('cobrado')
  })
})
