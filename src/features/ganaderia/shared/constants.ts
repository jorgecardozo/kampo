import type { CategoriaAnimal, EstadoAnimal, SexoAnimal, ViaAplicacion } from './types'

export const CATEGORIAS: CategoriaAnimal[] = ['Ternero/a', 'Vaquillona', 'Novillo', 'Vaca', 'Toro']
export const SEXOS: SexoAnimal[] = ['Hembra', 'Macho']

// Peso estimado (kg) por categoría. Se usa para autocompletar el peso al crear un
// animal sin peso, así el capital (peso × precio/kg) no queda en 0 hasta pesarlo.
export const PESO_ESTIMADO_POR_CATEGORIA: Record<CategoriaAnimal, number> = {
  'Ternero/a': 180,
  Vaquillona: 320,
  Novillo: 430,
  Vaca: 480,
  Toro: 600,
}
export const pesoEstimado = (categoria: string): number =>
  PESO_ESTIMADO_POR_CATEGORIA[categoria as CategoriaAnimal] ?? 0
// Categorías que pueden estar preñadas (las únicas que muestran el campo).
export const CATEGORIAS_PRENEZ: CategoriaAnimal[] = ['Vaca', 'Vaquillona']
export const puedePrenar = (categoria: string) => CATEGORIAS_PRENEZ.includes(categoria as CategoriaAnimal)
export const ESTADOS: EstadoAnimal[] = ['Activo', 'Vendido', 'Muerto', 'Perdido']
export const NOTAS_EDAD = ['Bebé', 'Joven', 'Nueva', 'Grande', 'Vieja'] as const
export const VIAS: ViaAplicacion[] = ['Subcutánea', 'Intramuscular', 'Oral', 'Intranasal']

export const RAZAS = [
  'Angus',
  'Hereford',
  'Brangus',
  'Braford',
  'Holando',
  'Criollo',
  'Limousin',
]

export const COLORES = ['Negro', 'Colorado', 'Overo', 'Barcino', 'Blanco', 'Tobiano']

// Muestra visual (CSS background) de cada pelaje para el cuadrito del selector.
// Overo / Barcino / Tobiano son pelajes con manchas o rayas → se dibujan con patrón.
const NEGRO = '#1c1917'
const COLORADO = '#9a3412'
const BLANCO = '#f5f5f4'
export const COLOR_SWATCH: Record<string, string> = {
  Negro: NEGRO,
  Colorado: COLORADO,
  Blanco: BLANCO,
  // Overo: base blanca con manchas coloradas.
  Overo: `radial-gradient(circle at 30% 30%, ${COLORADO} 0 28%, transparent 30%), radial-gradient(circle at 75% 70%, ${COLORADO} 0 24%, transparent 26%), ${BLANCO}`,
  // Barcino: rayas oscuras sobre colorado (atigrado).
  Barcino: `repeating-linear-gradient(135deg, ${NEGRO} 0 2px, ${COLORADO} 2px 5px)`,
  // Tobiano: base blanca con manchas negras grandes.
  Tobiano: `radial-gradient(circle at 25% 75%, ${NEGRO} 0 32%, transparent 34%), radial-gradient(circle at 80% 25%, ${NEGRO} 0 26%, transparent 28%), ${BLANCO}`,
}

export const POTREROS = [
  'Potrero 1 - Norte',
  'Potrero 2 - Sur',
  'Potrero 3 - Laguna',
  'Potrero 4 - Monte',
  'Corral Central',
]
