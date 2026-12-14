import { COLOR_SWATCH } from './constants'

// Cuadrito con la muestra del pelaje (color liso o patrón).
export const ColorSwatch = ({ color, className = '' }: { color: string; className?: string }) => {
  const background = COLOR_SWATCH[color]
  if (!background) return null
  return (
    <span
      aria-hidden
      className={`inline-block h-4 w-4 shrink-0 rounded border border-gray-300 dark:border-gray-500 ${className}`}
      style={{ background }}
    />
  )
}

// Label para el selector: nombre a la izquierda, cuadrito de color a la derecha.
export const ColorOptionLabel = ({ label, value }: { label: string; value: string }) => (
  <span className="flex w-full items-center justify-between gap-2">
    <span>{label}</span>
    <ColorSwatch color={value} />
  </span>
)

export default ColorSwatch
