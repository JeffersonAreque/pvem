'use strict';

const parametros = new URLSearchParams(window.location.search);
const eventoId = parametros.get('id');
let zonaActual = null;

function pintarMapa(butacas) {
  const mapa = document.getElementById('mapa');
  const filas = new Map();
  for (const butaca of butacas) {
    if (!filas.has(butaca.fila)) filas.set(butaca.fila, []);
    filas.get(butaca.fila).push(butaca);
  }
  const elementos = [...filas.entries()].map(([fila, lista]) => {
    const contenedor = crear('div', 'fila');
    contenedor.append(crear('strong', '', fila));
    for (const butaca of lista) {
      contenedor.append(celdaButaca(butaca));
    }
    return contenedor;
  });
  mapa.replaceChildren(...elementos);
  mapa.classList.remove('oculto');
}

async function verZona(zona) {
  zonaActual = zona;
  document.getElementById('titulo-mapa').textContent = `Zona ${zona.nombre}`;
  const butacas = await pedir(`/api/v1/eventos/${eventoId}/zonas/${zona.id}/butacas`);
  pintarMapa(butacas);
  document.getElementById('leyenda').classList.remove('oculto');
  document.getElementById('escenario').classList.remove('oculto');
  document.getElementById('mapa-vacio').classList.add('oculto');
}

// Vuelve a pintar la zona abierta despues de reservar
function refrescarZona() {
  return zonaActual ? verZona(zonaActual) : Promise.resolve();
}

function abrirZona(zona, fila) {
  document.querySelector('#zonas .activa')?.classList.remove('activa');
  fila.classList.add('activa');
  verZona(zona)
    .then(() => document.getElementById('sala').scrollIntoView({ block: 'nearest' }))
    .catch((error) => mostrarMensaje(document.getElementById('mensaje'), error.message, 'error'));
}

function filaZona(zona) {
  const fila = crear('tr');
  fila.append(
    crear('td', '', zona.nombre),
    crear('td', '', formatearSoles(zona.precioCentimos)),
    crear('td', '', `${zona.butacasDisponibles} de ${zona.aforo}`),
  );
  const accion = crear('td');
  const boton = crear('button', 'boton secundario', 'Ver butacas');
  boton.type = 'button';
  boton.addEventListener('click', () => abrirZona(zona, fila));
  accion.append(boton);
  fila.append(accion);
  return fila;
}

function pintarCabecera(evento) {
  document.title = `Aforo · ${evento.nombre}`;
  document.getElementById('nombre').textContent = evento.nombre;
  document
    .getElementById('detalle')
    .replaceChildren(
      datoConIcono('li', 'lugar', `${evento.recinto} · ${evento.ciudad}`),
      datoConIcono('li', 'reloj', formatearFecha(evento.fechaEvento)),
      datoConIcono('li', 'butaca', `Máximo ${evento.maxButacasComprador} butacas por comprador`),
    );
  const cabecera = document.getElementById('cabecera');
  cabecera.classList.add(tonoEvento(evento.id));
  cabecera.prepend(bloqueFecha(evento.fechaEvento));
}

async function cargarEvento() {
  const mensaje = document.getElementById('mensaje');
  try {
    const evento = await pedir(`/api/v1/eventos/${encodeURIComponent(eventoId)}`);
    pintarCabecera(evento);
    document.getElementById('zonas').replaceChildren(...evento.zonas.map(filaZona));
  } catch (error) {
    mostrarMensaje(mensaje, error.message, 'error');
  }
}

iniciarPagina(pintarSesion);
iniciarPagina(cargarEvento);
