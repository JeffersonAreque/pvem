'use strict';

const parametros = new URLSearchParams(window.location.search);
const eventoId = parametros.get('id');
let zonaActual = null;

// Al repintar se pierde el foco del teclado: pasa a la siguiente butaca libre
function recuperarFoco(mapa, indice) {
  if (indice < 0) return;
  const butacas = [...mapa.querySelectorAll('.butaca')];
  const libre = butacas.slice(indice).find((butaca) => !butaca.disabled);
  if (libre) libre.focus({ preventScroll: true });
}

function pintarMapa(butacas) {
  const mapa = document.getElementById('mapa');
  const filas = new Map();
  for (const butaca of butacas) {
    if (!filas.has(butaca.fila)) filas.set(butaca.fila, []);
    filas.get(butaca.fila).push(butaca);
  }
  const elementos = [...filas.entries()].map(([fila, lista]) => {
    const contenedor = crear('div', 'fila');
    const letra = crear('strong', '', fila);
    const letraFinal = crear('strong', '', fila);
    letraFinal.setAttribute('aria-hidden', 'true');
    contenedor.append(letra, ...lista.map(celdaButaca), letraFinal);
    return contenedor;
  });
  const foco = [...mapa.querySelectorAll('.butaca')].indexOf(document.activeElement);
  mapa.replaceChildren(...elementos);
  recuperarFoco(mapa, foco);
  mapa.classList.remove('oculto');
}

async function verZona(zona) {
  zonaActual = zona;
  document.getElementById('titulo-mapa').textContent = `Zona ${zona.nombre}`;
  const butacas = await pedir(`/api/v1/eventos/${eventoId}/zonas/${zona.id}/butacas`);
  pintarMapa(butacas);
  document.getElementById('sin-zona').classList.add('oculto');
  for (const id of ['leyenda', 'escenario']) {
    document.getElementById(id).classList.remove('oculto');
  }
}

// Vuelve a pintar la zona abierta despues de reservar
function refrescarZona() {
  return zonaActual ? verZona(zonaActual) : Promise.resolve();
}

// La tabla se presenta como tarjetas: el rol explicito conserva su semantica de tabla
function celdaZona(clase, ...contenido) {
  const celda = crear('td', clase);
  celda.setAttribute('role', 'cell');
  celda.append(...contenido);
  return celda;
}

function estadoZona(zona) {
  if (zona.butacasDisponibles === 0) return 'Agotada';
  return zona.butacasDisponibles * 10 <= zona.aforo ? 'Últimas butacas' : 'Disponible';
}

function datosZona(zona, maximo) {
  const lista = crear('ul');
  lista.append(
    crear('li', '', `${zona.butacasDisponibles} de ${zona.aforo} disponibles`),
    crear('li', '', `Máximo ${maximo} por comprador`),
    crear('li', '', 'Reserva de 10 minutos'),
  );
  return lista;
}

function botonZona(zona) {
  const boton = crear('button', 'boton claro', 'Ver butacas');
  boton.type = 'button';
  boton.addEventListener('click', () => {
    verZona(zona)
      .then(() => document.getElementById('sala').scrollIntoView())
      .catch((error) => mostrarMensaje(document.getElementById('mensaje'), error.message, 'error'));
  });
  return boton;
}

function filaZona(zona, maximo) {
  const fila = crear('tr', 'pase');
  fila.setAttribute('role', 'row');
  fila.append(
    celdaZona(
      'pase-nombre',
      crear('span', 'insignia', estadoZona(zona)),
      crear('strong', '', zona.nombre),
    ),
    celdaZona('pase-precio', formatearSoles(zona.precioCentimos)),
    celdaZona('pase-datos', datosZona(zona, maximo)),
    celdaZona('pase-accion', botonZona(zona)),
  );
  return fila;
}

function pintarEvento(evento) {
  document.title = `${evento.nombre} | Aforo`;
  document.getElementById('nombre').textContent = evento.nombre;
  document.getElementById('detalle').textContent =
    `${evento.recinto} · ${evento.ciudad} · ${formatearFecha(evento.fechaEvento)} · ` +
    `máximo ${evento.maxButacasComprador} butacas por comprador`;
  document.getElementById('precio-minimo').textContent = formatearSoles(evento.precioDesdeCentimos);
  document.getElementById('precio-desde').classList.remove('oculto');
  document
    .getElementById('zonas')
    .replaceChildren(...evento.zonas.map((zona) => filaZona(zona, evento.maxButacasComprador)));
}

async function cargarEvento() {
  const mensaje = document.getElementById('mensaje');
  document.getElementById('foto-evento').src = fotoEvento(eventoId);
  try {
    pintarEvento(await pedir(`/api/v1/eventos/${encodeURIComponent(eventoId)}`));
  } catch (error) {
    mostrarMensaje(mensaje, error.message, 'error');
  }
}

iniciarPagina(pintarSesion);
iniciarPagina(cargarEvento);
