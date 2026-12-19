import { useState } from 'react'
import { fireEvent, render, screen } from '@testing-library/react'
import { DecimalInput, parseDecimal } from './DecimalInput'

describe('parseDecimal', () => {
  it('acepta coma o punto como separador decimal', () => {
    expect(parseDecimal('276,6')).toBe(276.6)
    expect(parseDecimal('276.6')).toBe(276.6)
    expect(parseDecimal('')).toBe(0)
  })
})

const Harness = ({ initial = 0 }: { initial?: number }) => {
  const [v, setV] = useState<number>(initial)
  return (
    <>
      <DecimalInput aria-label="peso" value={v} onChange={setV} />
      <output data-testid="valor">{v}</output>
    </>
  )
}

describe('DecimalInput', () => {
  it('deja escribir el peso con coma y guarda el número', () => {
    render(<Harness />)
    const input = screen.getByLabelText('peso') as HTMLInputElement
    fireEvent.change(input, { target: { value: '276,6' } })
    expect(input.value).toBe('276,6')
    expect(screen.getByTestId('valor').textContent).toBe('276.6')
  })

  it('convierte el punto en coma y descarta letras y separadores extra', () => {
    render(<Harness />)
    const input = screen.getByLabelText('peso') as HTMLInputElement
    fireEvent.change(input, { target: { value: '27a6.6,5' } })
    expect(input.value).toBe('276,65')
    expect(screen.getByTestId('valor').textContent).toBe('276.65')
  })

  it('muestra con coma un valor que ya viene cargado', () => {
    render(<Harness initial={412.5} />)
    expect((screen.getByLabelText('peso') as HTMLInputElement).value).toBe('412,5')
  })

  it('usa el teclado decimal del celular', () => {
    render(<Harness />)
    expect(screen.getByLabelText('peso').getAttribute('inputmode')).toBe('decimal')
  })
})
