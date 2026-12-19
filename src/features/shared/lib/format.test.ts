import { daysUntil, formatDate, toISODate } from './format'

describe('fechas sin hora', () => {
  it('formatDate muestra el mismo día que se guardó (sin correrse por el huso horario)', () => {
    expect(formatDate('2026-12-18')).toBe('18/12/2026')
  })
  it('toISODate usa la fecha local', () => {
    expect(toISODate(new Date(2026, 11, 18, 23, 30))).toBe('2026-12-18')
  })
  it('daysUntil cuenta días enteros desde hoy', () => {
    expect(daysUntil(toISODate(new Date()))).toBe(0)
  })
})
