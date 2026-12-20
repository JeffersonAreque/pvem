// TC_RES_001 (RNF-03): 1 000 solicitudes simultaneas por la butaca B-12 de la zona Occidente.
// Resultado esperado: exactamente 1 reserva exitosa, 999 rechazos y 0 errores de servidor.
import http from 'k6/http';
import { sleep } from 'k6';
import { Counter } from 'k6/metrics';
import { URL_BASE, butacasDeZona, buscarEvento, prepararCompradores, reservar } from './comun.js';

const COMPRADORES = 1000;
// Margen para que los 1 000 VU abran su conexion antes del instante de partida comun
const MARGEN_PARTIDA_MS = 8000;
const exitosas = new Counter('reservas_exitosas');
const rechazadas = new Counter('reservas_rechazadas');
const erroresServidor = new Counter('errores_servidor');
const otras = new Counter('respuestas_inesperadas');

export const options = {
  setupTimeout: '5m',
  scenarios: {
    misma_butaca: {
      executor: 'per-vu-iterations',
      vus: COMPRADORES,
      iterations: 1,
      maxDuration: '2m',
    },
  },
  thresholds: {
    reservas_exitosas: ['count==1'],
    reservas_rechazadas: ['count==999'],
    errores_servidor: ['count==0'],
  },
};

export function setup() {
  const evento = buscarEvento('Festival Rock Andino 2027');
  const zona = evento.zonas.find((z) => z.nombre === 'Occidente');
  const butaca = butacasDeZona(evento.id, zona.id).find((b) => b.codigo === 'B-12');
  return {
    eventoId: evento.id,
    butacaId: butaca.id,
    compradores: prepararCompradores(1, COMPRADORES, evento.id),
    partida: Date.now() + MARGEN_PARTIDA_MS,
  };
}

export default function (datos) {
  const comprador = datos.compradores[__VU - 1];
  // La conexion queda abierta antes de la partida: las 1 000 reservas salen en el mismo instante
  http.get(`${URL_BASE}/api/v1/salud`, { tags: { nombre: 'preparacion' } });
  sleep(Math.max(0, datos.partida - Date.now()) / 1000);
  const respuesta = reservar(comprador, datos.eventoId, datos.butacaId);
  if (respuesta.status === 201) exitosas.add(1);
  else if (respuesta.status === 409) rechazadas.add(1);
  else if (respuesta.status >= 500 || respuesta.status === 0) erroresServidor.add(1);
  else otras.add(1);
}
