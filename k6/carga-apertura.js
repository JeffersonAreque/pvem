// Carga de apertura escalada al prototipo (recomendacion 2 del SQP; RNF-01 y RNF-02):
// 100 compradores consultan el evento y reservan butacas al azar durante 30 s.
// Criterio: p95 de la reserva <= 300 ms y tasa de error de servidor < 0,1 %.
import http from 'k6/http';
import { check } from 'k6';
import { Counter } from 'k6/metrics';
import { URL_BASE, butacasDeZona, buscarEvento, prepararCompradores, reservar } from './comun.js';

const COMPRADORES = 100;
// Compradores 1001 a 1100: no participan en TC_RES_001
const PRIMER_COMPRADOR = 1001;
const CARGA = { fase: 'carga' };
const exitosas = new Counter('reservas_exitosas');
// Un 403 o 400 no es error de servidor, pero indicaria que la compra no llega a la reserva
const inesperadas = new Counter('respuestas_inesperadas');

// Un 409 (butaca tomada o maximo alcanzado) es una respuesta valida del negocio, no un error
http.setResponseCallback(http.expectedStatuses({ min: 200, max: 499 }));

export const options = {
  setupTimeout: '3m',
  scenarios: {
    apertura: { executor: 'constant-vus', vus: COMPRADORES, duration: '30s' },
  },
  thresholds: {
    'http_req_duration{nombre:reserva}': ['p(95)<=300'],
    'http_req_failed{fase:carga}': ['rate<0.001'],
    reservas_exitosas: ['count>0'],
    respuestas_inesperadas: ['count==0'],
  },
};

function prepararEvento(nombre) {
  const evento = buscarEvento(nombre);
  const butacas = evento.zonas.flatMap((zona) =>
    butacasDeZona(evento.id, zona.id).map((b) => b.id),
  );
  return { id: evento.id, butacas };
}

export function setup() {
  const eventos = [
    prepararEvento('Final de la Liga Nacional de Voleibol'),
    prepararEvento('Clásico del Sur: Melgar contra Cienciano'),
  ];
  // Cada mitad de los compradores entra a la sala de espera de un evento
  const mitad = COMPRADORES / eventos.length;
  const compradores = eventos.flatMap((evento, i) =>
    prepararCompradores(PRIMER_COMPRADOR + i * mitad, mitad, evento.id).map((c) => ({
      ...c,
      evento: i,
    })),
  );
  return { eventos, compradores };
}

export default function (datos) {
  const comprador = datos.compradores[(__VU - 1) % datos.compradores.length];
  const evento = datos.eventos[comprador.evento];
  const consulta = http.get(`${URL_BASE}/api/v1/eventos/${evento.id}`, {
    tags: { nombre: 'catalogo', ...CARGA },
  });
  check(consulta, { 'catalogo responde 200': (r) => r.status === 200 });
  const butaca = evento.butacas[Math.floor(Math.random() * evento.butacas.length)];
  const respuesta = reservar(comprador, evento.id, butaca, CARGA);
  if (respuesta.status === 201) exitosas.add(1);
  else if (respuesta.status !== 409) inesperadas.add(1);
}
