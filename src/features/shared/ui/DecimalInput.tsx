import { useEffect, useState } from 'react'

// Convierte el texto de un input a número aceptando coma o punto como
// separador decimal ("276,6" y "276.6" → 276.6). Vacío o inválido → 0.
export const parseDecimal = (text: string): number => {
  const n = Number(text.replace(',', '.'))
  return Number.isFinite(n) ? n : 0
}

// Número → texto con coma decimal, como se escribe en Argentina (276.6 → "276,6").
const formatDecimal = (value: number | string | undefined | null): string => {
  if (value === '' || value === null || value === undefined) return ''
  const n = typeof value === 'number' ? value : parseDecimal(String(value))
  return String(n).replace('.', ',')
}

// Deja solo dígitos y un único separador decimal (se muestra siempre como coma).
const sanitize = (raw: string): string => {
  const s = raw.replace(/\./g, ',').replace(/[^\d,]/g, '')
  const i = s.indexOf(',')
  return i === -1 ? s : s.slice(0, i + 1) + s.slice(i + 1).replace(/,/g, '')
}

type Props = Omit<React.InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange' | 'type'> & {
  value: number | string | undefined | null
  onChange: (value: number) => void
}

// Input numérico que acepta coma decimal. Los <input type="number"> en el
// teclado de Android solo dejan poner punto; este usa el teclado decimal
// (inputMode) y acepta tanto coma como punto.
export const DecimalInput = ({ value, onChange, ...rest }: Props) => {
  const [text, setText] = useState(() => formatDecimal(value))

  // Si el valor cambia desde afuera (otro registro, reset del form), se refleja.
  useEffect(() => {
    const n = typeof value === 'number' ? value : parseDecimal(String(value ?? ''))
    if (parseDecimal(text) !== n) setText(formatDecimal(value))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value])

  return (
    <input
      {...rest}
      type="text"
      inputMode="decimal"
      autoComplete="off"
      value={text}
      onFocus={(e) => {
        // Con "0" de valor inicial, al entrar se selecciona para poder pisarlo.
        if (parseDecimal(text) === 0) e.target.select()
        rest.onFocus?.(e)
      }}
      onChange={(e) => {
        const t = sanitize(e.target.value)
        setText(t)
        onChange(parseDecimal(t))
      }}
    />
  )
}

export default DecimalInput
