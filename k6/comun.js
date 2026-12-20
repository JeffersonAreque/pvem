// Utilidades compartidas por los escenarios de k6
import http from 'k6/http';

export const URL_BASE = __ENV.URL_BASE || 'http://localhost:3000';
const CLAVE = __ENV.CLAVE_COMPRADOR || 'cambiar-clave-comprador';
const LOTE = 50;
const JSON_CABECERA = { 'Content-Type': 'application/json' };

export function correoCarga(numero) {
  return `carga${String(numero).padStart(4, '0')}@pvem.pe`;
}

export function buscarEvento(nombre) {
  const eventos = http.get(`${URL_BASE}/api/v1/eventos`).json();
  const evento = eventos.find((e) => e.nombre === nombre);
  if (!evento) throw new Error(`No existe el evento ${nombre}; falta cargar los datos de prueba`);
  return http.get(`${URL_BASE}/api/v1/eventos/${evento.id}`).json();
}

export function butacasDeZona(eventoId, zonaId) {
  return http.get(`${URL_BASE}/api/v1/eventos/${eventoId}/zonas/${zonaId}/butacas`).json();
}

function cookieDe(respuesta, csrf) {
  const valor = respuesta.cookies.pvem_sesion && respuesta.cookies.pvem_sesion[0];
  if (!valor) throw new Error(`No se pudo iniciar sesion (HTTP ${respuesta.status})`);
  return `pvem_sesion=${valor.value}; ${csrf.cookie}`;
}

// El token CSRF de doble envio no depende de la sesion: uno sirve para todos los compradores.
// Se pide una sola vez: si el almacen de cookies ya tiene el secreto, el servidor no lo
// vuelve a enviar y la respuesta llega sin Set-Cookie.
let csrfCompartido = null;

function obtenerCsrf() {
  if (!csrfCompartido) csrfCompartido = pedirCsrf();
  return csrfCompartido;
}

function pedirCsrf() {
  const respuesta = http.get(`${URL_BASE}/api/v1/csrf`, { jar: null });
  const cookie = respuesta.cookies.pvem_csrf && respuesta.cookies.pvem_csrf[0];
  if (!cookie) throw new Error(`No se obtuvo el token CSRF (HTTP ${respuesta.status})`);
  return { cookie: `pvem_csrf=${cookie.value}`, token: respuesta.json('token') };
}

// Cada comprador simula un cliente distinto: la sala de espera limita las solicitudes por IP
// y la plataforma toma la IP de X-Forwarded-For, como detras del WAF de preproduccion
function ipDe(numero) {
  return `10.20.${Math.floor(numero / 250)}.${(numero % 250) + 1}`;
}

function lote(desde, inicio, cantidad) {
  const numeros = [];
  for (let i = inicio; i < Math.min(inicio + LOTE, cantidad); i += 1) numeros.push(desde + i);
  return numeros;
}

// Inicia sesion y entra a la sala de espera con cada comprador, en lotes paralelos
export function prepararCompradores(desde, cantidad, eventoId) {
  const compradores = [];
  const csrf = obtenerCsrf();
  const cabeceras = { ...JSON_CABECERA, Cookie: csrf.cookie, 'X-CSRF-Token': csrf.token };
  const parametros = { headers: cabeceras, tags: { nombre: 'preparacion' }, jar: null };
  for (let inicio = 0; inicio < cantidad; inicio += LOTE) {
    const sesiones = http.batch(
      lote(desde, inicio, cantidad).map((n) => [
        'POST',
        `${URL_BASE}/api/v1/sesiones`,
        JSON.stringify({ correo: correoCarga(n), clave: CLAVE }),
        parametros,
      ]),
    );
    const numeros = lote(desde, inicio, cantidad);
    const cookies = sesiones.map((sesion) => cookieDe(sesion, csrf));
    const colas = http.batch(
      cookies.map((cookie, i) => [
        'POST',
        `${URL_BASE}/api/v1/eventos/${eventoId}/cola`,
        null,
        {
          headers: {
            Cookie: cookie,
            'X-CSRF-Token': csrf.token,
            'X-Forwarded-For': ipDe(numeros[i]),
          },
          tags: { nombre: 'preparacion' },
          jar: null,
        },
      ]),
    );
    colas.forEach((cola, i) =>
      compradores.push({ cookie: cookies[i], csrf: csrf.token, turno: cola.json('turno') || '' }),
    );
  }
  return compradores;
}

export function reservar(comprador, eventoId, butacaId, etiquetas = {}) {
  return http.post(`${URL_BASE}/api/v1/reservas`, JSON.stringify({ eventoId, butacaId }), {
    headers: {
      ...JSON_CABECERA,
      Cookie: comprador.cookie,
      'X-CSRF-Token': comprador.csrf,
      'X-Turno': comprador.turno,
    },
    tags: { nombre: 'reserva', ...etiquetas },
    // Cada VU envia la sesion de su comprador; el almacen de cookies no debe mezclarlas
    jar: null,
  });
}
