// Carga provisional de v0.1.0 sobre el catalogo: mismo criterio de medicion que la
// carga de apertura del SQP (p95 <= 300 ms y error < 0,1 %), escalado a 100 usuarios.
import http from 'k6/http';
import { check } from 'k6';

const URL_BASE = __ENV.URL_BASE || 'http://localhost:3000';

export const options = {
  scenarios: {
    catalogo: { executor: 'constant-vus', vus: 100, duration: '30s' },
  },
  thresholds: {
    http_req_duration: ['p(95)<=300'],
    http_req_failed: ['rate<0.001'],
  },
};

export default function () {
  const respuesta = http.get(`${URL_BASE}/api/v1/eventos`);
  check(respuesta, { 'responde 200': (r) => r.status === 200 });
}
