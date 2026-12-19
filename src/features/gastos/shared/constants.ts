export const MEDIOS_PAGO = ['Efectivo', 'Transferencia', 'Cheque', 'Tarjeta', 'Cuenta corriente']

export const CAMPOS = [
  'Campo La Esperanza',
  'Campo El Mirador',
  'Potrero Norte',
  'Potrero Sur',
  'General / Sin asignar',
]

export const RESPONSABLES = ['Jorge', 'Encargado', 'Capataz', 'Administración']

// Los organismos van primero: son los que el cliente pidió para ir anotando
// los pagos de caravanas y trámites.
export const PROVEEDORES = [
  'APROVIS',
  'SENASA',
  'Municipalidad',
  'Agro Insumos SRL',
  'YPF Agro',
  'Veterinaria del Campo',
  'Semillería Don Luis',
  'Repuestos La Rural',
  'Cooperativa Agrícola',
]

// Nombres de categorías iniciales del rubro campo.
export const CATEGORIAS_INICIALES = [
  'Semillas',
  'Fertilizantes',
  'Agroquímicos',
  'Combustible',
  'Mano de obra',
  'Maquinaria',
  'Veterinaria',
  'Alimento/Forraje',
  'Caravanas y trámites',
  'Servicios',
  'Impuestos',
  'Otros',
]

// Área de cada categoría sugerida (el resto va a "campo").
const CATEGORIAS_GANADERIA = new Set(['Veterinaria', 'Alimento/Forraje', 'Caravanas y trámites'])
export const areaCategoriaInicial = (nombre: string): 'campo' | 'ganaderia' =>
  CATEGORIAS_GANADERIA.has(nombre) ? 'ganaderia' : 'campo'
