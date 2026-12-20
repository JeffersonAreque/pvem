const ID = { type: 'string', pattern: '^[0-9]{1,18}$' } as const;
const TEXTO = (maximo: number) => ({ type: 'string', minLength: 2, maxLength: maximo }) as const;

export const CUERPO_SESION = {
  type: 'object',
  required: ['correo', 'clave'],
  additionalProperties: false,
  properties: {
    correo: { type: 'string', format: 'email', maxLength: 120 },
    clave: { type: 'string', minLength: 1, maxLength: 200 },
  },
} as const;

const ZONA = {
  type: 'object',
  required: ['nombre', 'precioCentimos', 'cantidadFilas', 'butacasPorFila'],
  additionalProperties: false,
  properties: {
    nombre: { type: 'string', enum: ['Occidente', 'Oriente', 'Norte', 'Sur'] },
    // Montos en centimos enteros: un valor con decimales se rechaza aqui
    precioCentimos: { type: 'integer', minimum: 100, maximum: 10000000 },
    cantidadFilas: { type: 'integer', minimum: 1, maximum: 26 },
    butacasPorFila: { type: 'integer', minimum: 1, maximum: 50 },
  },
} as const;

export const CUERPO_EVENTO = {
  type: 'object',
  required: ['nombre', 'recinto', 'ciudad', 'fechaEvento', 'maxButacasComprador', 'zonas'],
  additionalProperties: false,
  properties: {
    nombre: TEXTO(150),
    recinto: TEXTO(150),
    ciudad: TEXTO(80),
    fechaEvento: { type: 'string', format: 'date-time' },
    maxButacasComprador: { type: 'integer', minimum: 1, maximum: 10 },
    zonas: { type: 'array', minItems: 1, maxItems: 4, items: ZONA },
  },
} as const;

export const CUERPO_CAMBIOS_EVENTO = {
  type: 'object',
  minProperties: 1,
  additionalProperties: false,
  properties: {
    estado: { type: 'string', enum: ['borrador', 'publicado', 'cerrado'] },
    maxButacasComprador: { type: 'integer', minimum: 1, maximum: 10 },
  },
} as const;

export const PARAMS_EVENTO = {
  type: 'object',
  required: ['eventoId'],
  properties: { eventoId: ID },
} as const;
