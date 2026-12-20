# PVEM: Plataforma de Venta de Entradas para Eventos Masivos

Prototipo que implementa y verifica el Plan de Calidad de Software (SQP) del Caso 2,
"Pasarela de pagos para eventos masivos", del curso Calidad Aplicada a los Sistemas de
Información (UNAMAD). El plan y su exposición están en [`docs/`](docs/).

La evaluación de calidad está automatizada con GitHub Actions según ISO/IEC 25010:2023.
En cada push y pull request se miden tres características y se publica una tabla con el
resultado de cada criterio del SQP.

## Módulos

| Código | Módulo                            | Estado en v0.1.0                              |
| ------ | --------------------------------- | --------------------------------------------- |
| ESP    | Sala de espera                    | v0.2.0                                        |
| CAT    | Catálogo y butacas                | Implementado                                  |
| RES    | Reserva temporal                  | v0.2.0                                        |
| PAG    | Pago (procesador simulado)        | v0.2.0                                        |
| REG    | Registro y emisión con Kafka      | v0.2.0                                        |
| ADM    | Administración e inicio de sesión | Implementado (eventos, aforos, zonas y roles) |

El WAF y el reCAPTCHA de la sala de espera son infraestructura de preproducción y quedan
fuera del prototipo.

## Requisitos

- Node.js 22 LTS
- Docker con Docker Compose

## Ejecución local

```bash
cp .env.example .env          # cambiar las claves de ejemplo
docker compose up -d --build --wait
docker compose exec app node dist/scripts/sembrar.js
```

La plataforma queda en http://localhost:3000. Los datos de ejemplo crean tres eventos con
las zonas Occidente, Oriente, Norte y Sur (200 butacas cada una) y dos usuarios:
`admin@pvem.pe` y `comprador@pvem.pe`, con las claves definidas en `.env`.

PostgreSQL se publica en el puerto 5433 y Redis en el 6379, ambos solo en `127.0.0.1`.

## Pruebas

```bash
npm ci
docker compose up -d --wait postgres redis
npm run lint && npm run formato && npm run tipos
npm run test:cobertura        # Jest: unitarias e integración
npm run e2e                   # Playwright: requiere la plataforma levantada
```

Las pruebas de integración usan la base `pvem_pruebas` y la reinician en cada ejecución.

## Pipeline de calidad

Archivo: [`.github/workflows/calidad.yml`](.github/workflows/calidad.yml). Tres jobs en
paralelo; cada uno publica su tabla en el resumen del job, guarda sus reportes como
artefactos y falla cuando no se cumple un criterio.

| Job            | Característica                                        | Herramientas                                                           | Criterios del SQP                    |
| -------------- | ----------------------------------------------------- | ---------------------------------------------------------------------- | ------------------------------------ |
| mantenibilidad | Mantenibilidad (capacidad de prueba, modificabilidad) | ESLint, Prettier, tsc, Jest con cobertura, SonarQube Cloud, Playwright | CE-QA-01, CE-QA-02, CE-QA-03, RNF-14 |
| seguridad      | Seguridad                                             | `npm audit`, OWASP ZAP baseline y escaneo de API                       | CE-QA-03, RNF-11, RNF-16, CS-PRE-03  |
| rendimiento    | Eficiencia de desempeño                               | k6                                                                     | RNF-01, RNF-02, RNF-03 (TC_RES_001)  |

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
