import type { FastifyInstance } from 'fastify';
import type { Pool } from 'pg';
import { generarHashClave } from '../../src/compartido/contrasena';

export async function crearComprador(pool: Pool, correo: string, clave: string): Promise<string> {
  const { rows } = await pool.query<{ id: string }>(
    `INSERT INTO usuarios (correo, nombre, hash_clave, rol)
     VALUES ($1, $2, $3, 'comprador') RETURNING id::text`,
    [correo, `Comprador ${correo}`, await generarHashClave(clave)],
  );
  return rows[0].id;
}

// Devuelve la cabecera Cookie lista para app.inject
export async function iniciarSesion(
  app: FastifyInstance,
  correo: string,
  clave: string,
): Promise<string> {
  const respuesta = await app.inject({
    method: 'POST',
    url: '/api/v1/sesiones',
    payload: { correo, clave },
  });
  const cookie = respuesta.cookies.find((c) => c.name === 'pvem_sesion');
  if (cookie === undefined) {
    throw new Error(`No se pudo iniciar sesion con ${correo}`);
  }
  return `pvem_sesion=${cookie.value}`;
}
