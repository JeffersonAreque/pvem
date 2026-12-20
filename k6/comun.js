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

function cookieDe(respuesta) {
  const valor = respuesta.cookies.pvem_sesion && respuesta.cookies.pvem_sesion[0];
  if (!valor) throw new Error(`No se pudo iniciar sesion (HTTP ${respuesta.status})`);
  return `pvem_sesion=${valor.value}`;
}

function lote(desde, inicio, cantidad) {
  const numeros = [];
  for (let i = inicio; i < Math.min(inicio + LOTE, cantidad); i += 1) numeros.push(desde + i);
  return numeros;
}

// Inicia sesion y entra a la sala de espera con cada comprador, en lotes paralelos
export function prepararCompradores(desde, cantidad, eventoId) {
  const compradores = [];
  const parametros = { headers: JSON_CABECERA, tags: { nombre: 'preparacion' } };
  for (let inicio = 0; inicio < cantidad; inicio += LOTE) {
    const sesiones = http.batch(
      lote(desde, inicio, cantidad).map((n) => [
        'POST',
        `${URL_BASE}/api/v1/sesiones`,
        JSON.stringify({ correo: correoCarga(n), clave: CLAVE }),
        parametros,
      ]),
    );
    const cookies = sesiones.map(cookieDe);
    const colas = http.batch(
      cookies.map((cookie) => [
        'POST',
        `${URL_BASE}/api/v1/eventos/${eventoId}/cola`,
        null,
        { headers: { Cookie: cookie }, tags: { nombre: 'preparacion' } },
      ]),
    );
    colas.forEach((cola, i) =>
      compradores.push({ cookie: cookies[i], turno: cola.json('turno') || '' }),
    );
  }
  return compradores;
}

export function reservar(comprador, eventoId, butacaId, etiquetas = {}) {
  return http.post(`${URL_BASE}/api/v1/reservas`, JSON.stringify({ eventoId, butacaId }), {
    headers: { ...JSON_CABECERA, Cookie: comprador.cookie, 'X-Turno': comprador.turno },
    tags: { nombre: 'reserva', ...etiquetas },
    // Cada VU envia la sesion de su comprador; el almacen de cookies no debe mezclarlas
    jar: null,
  });
}
