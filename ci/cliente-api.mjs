// Cliente HTTP minimo para las pruebas de seguridad que corren contra la plataforma levantada
export const URL_BASE = process.env.URL_BASE ?? 'http://localhost:3000';

export async function pedir(ruta, opciones = {}) {
  const respuesta = await fetch(`${URL_BASE}${ruta}`, {
    ...opciones,
    headers: { 'content-type': 'application/json', ...(opciones.headers ?? {}) },
  });
  const cuerpo = await respuesta.json().catch(() => ({}));
  return { codigo: respuesta.status, cuerpo };
}

export async function iniciarSesion(correo, clave) {
  const respuesta = await fetch(`${URL_BASE}/api/v1/sesiones`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ correo, clave }),
  });
  const cookie = respuesta.headers.get('set-cookie')?.split(';')[0];
  if (!respuesta.ok || !cookie) throw new Error(`No se pudo iniciar sesion (${respuesta.status})`);
  return cookie;
}

export async function butacaLibre(nombreEvento, nombreZona) {
  const { cuerpo: eventos } = await pedir('/api/v1/eventos');
  const evento = eventos.find((e) => e.nombre === nombreEvento);
  const { cuerpo: detalle } = await pedir(`/api/v1/eventos/${evento.id}`);
  const zona = detalle.zonas.find((z) => z.nombre === nombreZona);
  const { cuerpo: butacas } = await pedir(`/api/v1/eventos/${evento.id}/zonas/${zona.id}/butacas`);
  const butaca = butacas.find((b) => b.estado === 'disponible');
  return { eventoId: evento.id, butacaId: butaca.id, codigo: butaca.codigo };
}
