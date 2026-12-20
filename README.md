# PVEM: Plataforma de Venta de Entradas para Eventos Masivos

Prototipo que implementa y verifica el Plan de Calidad de Software (SQP) del Caso 2,
"Pasarela de pagos para eventos masivos", del curso Calidad Aplicada a los Sistemas de
Información (UNAMAD). El plan y su exposición están en [`docs/`](docs/).

La evaluación de calidad está automatizada con GitHub Actions según ISO/IEC 25010:2023.
En cada push a `main` o `develop`, en cada etiqueta de versión y en cada pull request se
miden tres características y se publica una tabla con el resultado de cada criterio del SQP.

## Módulos

| Código | Módulo                            | Qué hace en el prototipo                                                               |
| ------ | --------------------------------- | -------------------------------------------------------------------------------------- |
| ESP    | Sala de espera                    | Cola por evento con cupo, posición actualizada cada 10 s y turno firmado de 15 minutos |
| CAT    | Catálogo y butacas                | Eventos, zonas y mapa de butacas (disponible, reservada, vendida) con caché en Redis   |
| RES    | Reserva temporal                  | `POST /api/v1/reservas` atómica en Redis, expira a los 10 min, máximo por comprador    |
| PAG    | Pago (procesador simulado)        | Clave de idempotencia, tiempo límite de 10 s, reintento seguro y circuit breaker       |
| REG    | Registro y emisión con Kafka      | Consumidor que guarda la compra, emite la entrada y su código QR                       |
| ADM    | Administración e inicio de sesión | Eventos, aforos, zonas y roles                                                         |

El procesador de pagos simulado (`src/procesador`) corre como servicio aparte, con latencia
configurable y un modo "caído". La plataforma solo guarda su token y los últimos cuatro
dígitos, nunca el número de tarjeta (RNF-16). Tarjeta de prueba aprobada:
4111 1111 1111 1111; las que terminan en 0002 se rechazan por fondos insuficientes.

### Seguridad

- Cabeceras CSP, X-Frame-Options y X-Content-Type-Options en todas las respuestas.
- Cookies HttpOnly y SameSite estricto; con `NODE_ENV=production` también Secure.
- Protección CSRF de doble envío: el navegador pide un token en `/api/v1/csrf` y lo manda en
  la cabecera `X-CSRF-Token` de cada solicitud que modifica datos.
- La reserva exige el turno firmado de la sala de espera, del mismo comprador y evento
  (RNF-11); un acceso sin turno responde 403 y queda registrado.
- La sala de espera limita a 30 solicitudes por minuto e IP. Con `CONFIAR_PROXY=true` la IP
  se toma de `X-Forwarded-For`, como detrás del WAF de preproducción.
- Redis exige clave (`REDIS_CLAVE`).

El WAF y el reCAPTCHA de la sala de espera son infraestructura de preproducción y quedan
fuera del prototipo.

### Historia de defectos

- v0.2.1 corrige DEF-2026-0007: varias reservas para la misma butaca con solicitudes
  simultáneas (TC_RES_001). La reserva usa la operación atómica `SET NX EX` de la sección
  4.4 del SQP y expira a los 10 minutos (RNF-10); el máximo de butacas por comprador
  tampoco se puede superar con solicitudes en paralelo.
- v0.3.0 corrige los hallazgos de ZAP (cabeceras), exige el turno (TC_SEG_001) y cierra una
  redirección abierta en el inicio de sesión (DEF-2026-0008).
- v0.4.0 corrige los hallazgos de SonarQube Cloud: el orden explícito de las migraciones
  (DEF-2026-0001), los errores de carga que las páginas no mostraban (DEF-2026-0002 a 0004)
  y un encabezado vacío.
- v1.0.0 es la versión final: los tres jobs del pipeline cumplen todos sus criterios.
- v1.0.1 hace que las corridas de main y de la etiqueta analicen el mismo commit en Sonar
  una tras otra (DEF-2026-0016).

## Requisitos

- Node.js 22 LTS
- Docker con Docker Compose

## Ejecución local

```bash
cp .env.example .env          # cambiar las claves de ejemplo
docker compose up -d --build --wait
docker compose exec app node dist/scripts/sembrar.js
docker compose exec app node dist/scripts/sembrar-carga.js   # solo para las pruebas de carga
```

La plataforma queda en http://localhost:3000. Los datos de ejemplo crean tres eventos con
las zonas Occidente, Oriente, Norte y Sur (200 butacas cada una) y dos usuarios:
`admin@pvem.pe` y `comprador@pvem.pe`, con las claves definidas en `.env`.

Compose levanta PostgreSQL, Redis, Kafka (un nodo KRaft), el procesador simulado y la
plataforma. PostgreSQL (5433), Redis (6379), Kafka (9092) y el procesador (4000) se
publican solo en `127.0.0.1`.

## Pruebas

```bash
npm ci
docker compose up -d --wait postgres redis kafka
npm run lint && npm run formato && npm run tipos
npm run test:cobertura        # Jest: unitarias e integración
npm run e2e                   # Playwright: requiere la plataforma levantada
```

Las pruebas de integración usan la base `pvem_pruebas` y la reinician en cada ejecución.
Las de registro publican y consumen mensajes reales en Kafka.

## Pipeline de calidad

Archivo: [`.github/workflows/calidad.yml`](.github/workflows/calidad.yml). Tres jobs en
paralelo; cada uno publica su tabla en el resumen del job, guarda sus reportes como
artefactos y falla cuando no se cumple un criterio.

| Job            | Característica                                        | Herramientas                                                           | Criterios del SQP                    |
| -------------- | ----------------------------------------------------- | ---------------------------------------------------------------------- | ------------------------------------ |
| mantenibilidad | Mantenibilidad (capacidad de prueba, modificabilidad) | ESLint, Prettier, tsc, Jest con cobertura, SonarQube Cloud, Playwright | CE-QA-01, CE-QA-02, CE-QA-03, RNF-14 |
| seguridad      | Seguridad                                             | `npm audit`, OWASP ZAP baseline y escaneo de API                       | CE-QA-03, RNF-11, RNF-16, CS-PRE-03  |
| rendimiento    | Eficiencia de desempeño                               | k6                                                                     | RNF-01, RNF-02, RNF-03 (TC_RES_001)  |

El job de rendimiento ejecuta TC_RES_001 (1 000 compradores que reservan la butaca B-12 de
Occidente en el mismo instante) y la carga de apertura (100 compradores durante 30 s). El de
seguridad agrega TC_SEG_001 (reservar sin turno) y TC_SEG_003 (buscar el número de la
tarjeta de prueba en la base de datos y en los registros tras una compra).

Las reglas de ZAP que hacen fallar el job están en [`.zap/rules.tsv`](.zap/rules.tsv):
cabeceras CSP, X-Frame-Options y X-Content-Type-Options, cookies sin HttpOnly o SameSite y
formularios sin protección CSRF.

Para el análisis con SonarQube Cloud, el repositorio necesita el secreto `SONAR_TOKEN` y
las variables `SONAR_ORGANIZACION` y `SONAR_PROYECTO`. Sin el secreto, el paso se reporta
como "No ejecutado".

## Convenciones

Las del capítulo IV del SQP: nombres en español sin tildes, funciones de 30 líneas como
máximo y complejidad ciclomática de 10 como máximo (verificadas por ESLint), montos en
céntimos enteros, consultas parametrizadas, Conventional Commits con el código del módulo
como alcance, ramas `main`, `develop` y `feature/PVEM-<n>-<descripcion>`, y versionado
semántico con etiquetas Git.
