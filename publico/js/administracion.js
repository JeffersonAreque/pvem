'use strict';

const ZONAS = ['Occidente', 'Oriente', 'Norte', 'Sur'];
const SIGUIENTE_ESTADO = { borrador: 'publicado', publicado: 'cerrado' };
const TEXTO_ACCION = { borrador: 'Publicar', publicado: 'Cerrar venta' };

async function cambiarEstado(evento) {
  const mensaje = document.getElementById('mensaje');
  try {
    await pedir(`/api/v1/administracion/eventos/${evento.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ estado: SIGUIENTE_ESTADO[evento.estado] }),
    });
    await cargarEventos();
  } catch (error) {
    mostrarMensaje(mensaje, error.message, 'error');
  }
}

function filaEvento(evento) {
  const fila = crear('tr');
  const estado = crear('td');
  estado.append(crear('span', `estado ${evento.estado}`, evento.estado));
  fila.append(
    crear('td', '', evento.nombre),
    crear('td', '', `${evento.recinto}, ${evento.ciudad}`),
    crear('td', '', formatearFecha(evento.fechaEvento)),
    estado,
  );
  const accion = crear('td');
  if (TEXTO_ACCION[evento.estado]) {
    const boton = crear('button', 'boton secundario', TEXTO_ACCION[evento.estado]);
    boton.type = 'button';
    boton.addEventListener('click', () => cambiarEstado(evento));
    accion.append(boton);
  }
  fila.append(accion);
  return fila;
}

function pintarCifras(eventos) {
  document.getElementById('cifra-total').textContent = String(eventos.length);
  for (const estado of ['publicado', 'borrador', 'cerrado']) {
    const cantidad = eventos.filter((evento) => evento.estado === estado).length;
    document.getElementById(`cifra-${estado}`).textContent = String(cantidad);
  }
}

async function cargarEventos() {
  const eventos = await pedir('/api/v1/administracion/eventos');
  pintarCifras(eventos);
  document.getElementById('eventos').replaceChildren(...eventos.map(filaEvento));
}

// Convierte "250.5" en 25050 sin pasar por coma flotante
function solesACentimos(texto) {
  const [entero, decimales = ''] = texto.split('.');
  return Number(entero) * 100 + Number(decimales.padEnd(2, '0').slice(0, 2));
}

function leerFormulario(formulario) {
  const datos = new FormData(formulario);
  const filas = Number(datos.get('cantidadFilas'));
  const porFila = Number(datos.get('butacasPorFila'));
  const zonas = ZONAS.filter((zona) => datos.get(`precio${zona}`) !== '').map((zona) => ({
    nombre: zona,
    precioCentimos: solesACentimos(datos.get(`precio${zona}`)),
    cantidadFilas: filas,
    butacasPorFila: porFila,
  }));
  return {
    nombre: datos.get('nombre'),
    recinto: datos.get('recinto'),
    ciudad: datos.get('ciudad'),
    fechaEvento: `${datos.get('fechaEvento')}:00-05:00`,
    maxButacasComprador: Number(datos.get('maxButacasComprador')),
    zonas,
  };
}

async function crearEvento(evento) {
  evento.preventDefault();
  const mensaje = document.getElementById('mensaje');
  try {
    const creado = await pedir('/api/v1/administracion/eventos', {
      method: 'POST',
      body: JSON.stringify(leerFormulario(evento.target)),
    });
    mostrarMensaje(mensaje, `Evento "${creado.nombre}" creado en borrador.`, 'exito');
    evento.target.reset();
    await cargarEventos();
  } catch (error) {
    mostrarMensaje(mensaje, error.message, 'error');
  }
}

// En pantallas angostas el menu lateral se abre sobre el contenido
function alternarMenu(abierto) {
  document.body.classList.toggle('menu-abierto', abierto);
  document.getElementById('alternar-menu').setAttribute('aria-expanded', String(abierto));
}

function prepararMenu() {
  const boton = document.getElementById('alternar-menu');
  boton.addEventListener('click', () => {
    alternarMenu(!document.body.classList.contains('menu-abierto'));
  });
  document.getElementById('telon').addEventListener('click', () => alternarMenu(false));
  document.querySelectorAll('.lateral nav a').forEach((enlace) => {
    enlace.addEventListener('click', () => alternarMenu(false));
  });
  document.addEventListener('keydown', (evento) => {
    if (evento.key !== 'Escape' || !document.body.classList.contains('menu-abierto')) return;
    alternarMenu(false);
    boton.focus();
  });
}

async function iniciarPanel() {
  const usuario = await pintarSesion();
  if (!usuario || usuario.rol !== 'administrador') {
    window.location.href = '/ingresar.html';
    return;
  }
  document.getElementById('panel').classList.remove('oculto');
  document.getElementById('nuevo-evento').addEventListener('submit', crearEvento);
  await cargarEventos();
}

prepararMenu();
iniciarPagina(iniciarPanel);
