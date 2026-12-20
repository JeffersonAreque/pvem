// Cliente HTTP minimo para las pruebas de seguridad que corren contra la plataforma levantada.
// Envia el token CSRF como el navegador, para que un 403 venga del control que se prueba.
export const URL_BASE = process.env.URL_BASE ?? 'http://localhost:3000';

const csrf = { cookie: '', token: '' };

async function prepararCsrf() {
  if (csrf.token) return;
  const respuesta = await fetch(`${URL_BASE}/api/v1/csrf`);
  csrf.cookie = respuesta.headers.getSetCookie()[0].split(';')[0];
  csrf.token = (await respuesta.json()).token;
}

function cabeceras(opciones) {
  const propias = opciones.headers ?? {};
  const cookies = [propias.cookie, csrf.cookie].filter(Boolean).join('; ');
  // Content-Type solo con cuerpo: Fastify rechaza con 400 un JSON vacio (como DEF-2026-0009)
  return {
    ...(opciones.body ? { 'content-type': 'application/json' } : {}),
    ...propias,
    cookie: cookies,
    'x-csrf-token': csrf.token,
  };
}

export async function pedir(ruta, opciones = {}) {
  await prepararCsrf();
  const respuesta = await fetch(`${URL_BASE}${ruta}`, {
    ...opciones,
    headers: cabeceras(opciones),
  });
  const cuerpo = await respuesta.json().catch(() => ({}));
  return { codigo: respuesta.status, cuerpo };
}

export async function iniciarSesion(correo, clave) {
  await prepararCsrf();
  const respuesta = await fetch(`${URL_BASE}/api/v1/sesiones`, {
    method: 'POST',
    headers: cabeceras({ body: true }),
    body: JSON.stringify({ correo, clave }),
  });
  const cookie = respuesta.headers
    .getSetCookie()
    .find((valor) => valor.startsWith('pvem_sesion='))
    ?.split(';')[0];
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
