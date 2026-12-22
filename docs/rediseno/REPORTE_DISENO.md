# Reporte del rediseño (PVEM-13)

Rama `feature/PVEM-13-rediseno-ui`, creada desde `develop`. El sistema se muestra ahora como
**Aforo**; los nombres de paquetes, carpetas y código no cambian. Solo se modificó `publico/`:
el backend, las rutas de la API y los tests quedaron igual.

## Resultados

| Verificación | Resultado | Detalle |
| --- | --- | --- |
| ESLint y tipos | Cumple | Sin errores |
| Prettier | Cumple | Sin diferencias en los archivos versionados |
| Jest | Cumple | 113 de 113; 91,91 % de ramas y 98,65 % de líneas |
| Playwright | Cumple | 11 de 11, sin modificar los tests |
| Accesibilidad (axe-core, WCAG 2.2 AA) | Cumple | 0 violaciones en 7 pantallas, a 1440 y 390 px |
| CSP | Cumple | Ningún recurso bloqueado en el flujo completo |
| Pipeline `calidad.yml` | Cumple | Los tres jobs aprobados, ver abajo |

Axe no mide texto sobre fotos, así que ese contraste se calculó con los píxeles del fondo. El
peor caso fue 4,1:1 en un título grande (AA pide 3:1), y después se oscureció más esa foto. El
texto normal quedó siempre por encima de 4,5:1.

Las pruebas locales usaron una base, un Redis lógico y un Kafka aparte. Los datos de la
plataforma que estaba en marcha no se tocaron.

### Pipeline

[Corrida 51028465902](https://github.com/JeffersonAreque/pvem/actions/runs/51028465902) del
[PR 18](https://github.com/JeffersonAreque/pvem/pull/18), 22 de diciembre de 2026. Evaluó todo el
código del rediseño; el commit posterior solo agrega este apartado.

| Job | Resultado | Detalle |
| --- | --- | --- |
| Mantenibilidad | Cumple | Jest 113 de 113, ramas 91,91 % (reserva 96,43 %, pago 90,38 %), Playwright 11 de 11, quality gate de Sonar aprobado con 0 hallazgos |
| Seguridad | Cumple | 0 alertas en las seis reglas de ZAP, 0 vulnerabilidades críticas, TC_SEG_001 y TC_SEG_003 aprobados |
| Rendimiento | Cumple | TC_RES_001: 1 reserva, 999 rechazos, 0 errores. Carga de apertura: p95 de 56,82 ms y 0 % de error |

## Decisiones

- **Tipografía.** ONDO usa Asta Sans, que no incluye tildes, "ñ" ni "¿". Se reemplazó por Hanken
  Grotesk, de forma parecida y con licencia OFL.
- **Acento único.** ONDO es carmesí y Reservita, rosa. Se usa el carmesí de ONDO (`#c8102e`) en
  todo el sitio, incluido el panel claro.
- **Contador de 10 minutos.** La API no informa cuándo vence una reserva y el backend no debía
  cambiar. El navegador cuenta desde que recibe la confirmación; si la reserva se hizo en otra
  pestaña, el contador no aparece.
- **Lectores de pantalla.** El contador avisa una vez por minuto, no cada segundo. La posición en
  la fila se anuncia solo cuando cambia.
- **Confirmación con QR.** Se muestra en `/entradas.html`, porque los E2E exigen esa dirección al
  terminar el pago. Al recargar vuelve la lista normal.
- **Zonas como pulseras.** Siguen siendo una tabla para los tests y los lectores de pantalla.
- **Fotos por evento.** El catálogo no guarda imágenes, así que se asignan según el número del
  evento. Son todas de conciertos, también en los eventos deportivos: ONDO no trae otras.

## Lo que no se replicó

- Crear cuenta, reseñas, galería y favoritos de Reservita: PVEM no tiene esas funciones.
- Gráficos de ventas de TailAdmin: la API no entrega esos datos. Las cifras del panel se
  cuentan de la lista real de eventos.
- Animaciones con GSAP, Lenis y Alpine: se rehicieron con CSS y JavaScript propio. En los
  navegadores sin animaciones por scroll se ve el diseño final, quieto.

## Capturas antes y después

Tomadas con Playwright a 1440 x 900. Las de página completa usan movimiento reducido. La sala de
espera es real: otro comprador ocupaba el único cupo.

### Portada

| Antes | Después |
| --- | --- |
| ![Portada, antes](capturas/antes/01-portada.png) | ![Portada, después](capturas/despues/01-portada.png) |

### Portada completa

| Antes | Después |
| --- | --- |
| ![Portada completa, antes](capturas/antes/02-portada-completa.png) | ![Portada completa, después](capturas/despues/02-portada-completa.png) |

### Inicio de sesión

| Antes | Después |
| --- | --- |
| ![Inicio de sesión, antes](capturas/antes/03-ingresar.png) | ![Inicio de sesión, después](capturas/despues/03-ingresar.png) |

### Evento y zonas

| Antes | Después |
| --- | --- |
| ![Evento y zonas, antes](capturas/antes/04-evento.png) | ![Evento y zonas, después](capturas/despues/04-evento.png) |

### Sala de espera

| Antes | Después |
| --- | --- |
| ![Sala de espera, antes](capturas/antes/05-sala-de-espera.png) | ![Sala de espera, después](capturas/despues/05-sala-de-espera.png) |

### Butacas

| Antes | Después |
| --- | --- |
| ![Butacas, antes](capturas/antes/06-butacas.png) | ![Butacas, después](capturas/despues/06-butacas.png) |

### Pago

| Antes | Después |
| --- | --- |
| ![Pago, antes](capturas/antes/07-pago.png) | ![Pago, después](capturas/despues/07-pago.png) |

### Confirmación con QR

| Antes | Después |
| --- | --- |
| ![Confirmación con QR, antes](capturas/antes/08-confirmacion-con-qr.png) | ![Confirmación con QR, después](capturas/despues/08-confirmacion-con-qr.png) |

### Mis entradas

| Antes | Después |
| --- | --- |
| ![Mis entradas, antes](capturas/antes/09-mis-entradas.png) | ![Mis entradas, después](capturas/despues/09-mis-entradas.png) |

### Administración

| Antes | Después |
| --- | --- |
| ![Administración, antes](capturas/antes/10-administracion.png) | ![Administración, después](capturas/despues/10-administracion.png) |

### Móvil (390 x 844)

| Portada | Sala de espera | Butacas | Pago |
| --- | --- | --- | --- |
| ![Portada](capturas/movil/01-portada.png) | ![Sala de espera](capturas/movil/05-sala-de-espera.png) | ![Butacas](capturas/movil/06-butacas.png) | ![Pago](capturas/movil/07-pago.png) |
