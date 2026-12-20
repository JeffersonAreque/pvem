import type { FastifyInstance } from 'fastify';
import QRCode from 'qrcode';
import { ErrorAplicacion } from '../../compartido/errores';
import { exigirUsuario } from '../administracion/autenticacion';

interface Entrada {
  entradaId: string;
  codigo: string;
  evento: string;
  recinto: string;
  fechaEvento: string;
  zona: string;
  butaca: string;
}

const PARAMS_ENTRADA = {
  type: 'object',
  required: ['entradaId'],
  properties: { entradaId: { type: 'string', pattern: '^[0-9]{1,18}$' } },
} as const;

const CONSULTA_ENTRADAS = `SELECT en.id::text AS "entradaId", en.codigo, e.nombre AS evento,
    e.recinto, to_char(e.fecha_evento AT TIME ZONE 'America/Lima', 'YYYY-MM-DD"T"HH24:MI')
    AS "fechaEvento", z.nombre AS zona, b.codigo AS butaca
  FROM entradas en
  JOIN eventos e ON e.id = en.evento_id
  JOIN butacas b ON b.id = en.butaca_id
  JOIN zonas z ON z.id = b.zona_id
  WHERE en.comprador_id = $1`;

export async function rutasRegistro(app: FastifyInstance): Promise<void> {
  const etiquetas = ['entradas'];
  app.get('/api/v1/entradas', { schema: { tags: etiquetas } }, async (solicitud) => {
    const usuario = await exigirUsuario(solicitud, 'comprador');
    const { rows } = await app.bd.query<Entrada>(`${CONSULTA_ENTRADAS} ORDER BY en.id`, [
      usuario.id,
    ]);
    return rows;
  });
  app.get<{ Params: { entradaId: string } }>(
    '/api/v1/entradas/:entradaId/qr',
    { schema: { tags: etiquetas, params: PARAMS_ENTRADA } },
    async (solicitud, respuesta) => {
      const usuario = await exigirUsuario(solicitud, 'comprador');
      const { rows } = await app.bd.query<Entrada>(`${CONSULTA_ENTRADAS} AND en.id = $2`, [
        usuario.id,
        solicitud.params.entradaId,
      ]);
      if (rows.length === 0) {
        throw new ErrorAplicacion(404, 'Entrada no encontrada');
      }
      const svg = await QRCode.toString(`PVEM:${rows[0].codigo}`, { type: 'svg', margin: 1 });
      return respuesta.type('image/svg+xml').send(svg);
    },
  );
}
