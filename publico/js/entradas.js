'use strict';

const CLAVE_CONFIRMACION = 'pvem_confirmacion';
const ahora = new Date();

// Las fechas de la API vienen en hora de Lima, sin zona
function esProxima(entrada) {
  return new Date(`${entrada.fechaEvento}:00-05:00`) >= ahora;
}

function imagenQr(entrada) {
  const qr = crear('img', 'qr');
  qr.src = `/api/v1/entradas/${entrada.entradaId}/qr`;
  qr.alt = `Código QR de la entrada ${entrada.zona} ${entrada.butaca}`;
  qr.width = 160;
  qr.height = 160;
  return qr;
}

function datoEntrada(nombreIcono, texto) {
  const dato = crear('p', 'dato');
  dato.append(icono(nombreIcono), texto);
  return dato;
}

function tarjetaEntrada(entrada) {
  const tarjeta = crear('article', 'entrada');
  const estado = crear('div', 'entrada-estado');
  estado.append(
    datoEntrada('calendario', formatearFecha(entrada.fechaEvento)),
    crear('span', 'insignia', 'Confirmada'),
  );
  tarjeta.append(
    estado,
    crear('h3', '', entrada.evento),
    datoEntrada('butaca', `Zona ${entrada.zona} · Butaca ${entrada.butaca}`),
    datoEntrada('lugar', entrada.recinto),
    imagenQr(entrada),
  );
  return tarjeta;
}

const FILTROS = {
  todas: () => true,
  proximas: esProxima,
  pasadas: (entrada) => !esProxima(entrada),
};

function pintarEntradas(entradas, filtro) {
  const visibles = entradas.filter(FILTROS[filtro]);
  const tarjetas =
    visibles.length > 0
      ? visibles.map(tarjetaEntrada)
      : [crear('p', 'nota', 'No hay entradas en esta lista.')];
  document.getElementById('entradas').replaceChildren(...tarjetas);
  document.querySelectorAll('[data-filtro]').forEach((boton) => {
    boton.setAttribute('aria-pressed', String(boton.dataset.filtro === filtro));
  });
}

function pintarTablero(usuario, entradas) {
  const cifras = {
    'cifra-eventos': new Set(entradas.map((entrada) => entrada.evento)).size,
    'cifra-entradas': entradas.length,
    'cifra-proximas': entradas.filter(esProxima).length,
  };
  for (const [id, valor] of Object.entries(cifras)) {
    document.getElementById(id).textContent = String(valor);
  }
  document.getElementById('saludo').textContent = `, ${usuario.nombre}`;
  document.querySelectorAll('[data-filtro]').forEach((boton) => {
    boton.addEventListener('click', () => pintarEntradas(entradas, boton.dataset.filtro));
  });
  pintarEntradas(entradas, 'todas');
}

// Se lee una sola vez: al recargar se vuelve a la lista normal
function leerConfirmacion() {
  const guardada = sessionStorage.getItem(CLAVE_CONFIRMACION);
  sessionStorage.removeItem(CLAVE_CONFIRMACION);
  return guardada ? JSON.parse(guardada) : null;
}

function codigoEntrada(entrada) {
  const figura = crear('figure');
  figura.append(
    imagenQr(entrada),
    crear('figcaption', '', `Zona ${entrada.zona} · ${entrada.butaca}`),
  );
  return figura;
}

function filaDetalle([nombre, valor]) {
  const fila = crear('div');
  fila.append(crear('dt', '', nombre), crear('dd', '', valor));
  return fila;
}

function pintarConfirmacion(confirmacion, entradas) {
  const compradas = entradas.filter(
    (entrada) =>
      entrada.evento === confirmacion.evento &&
      confirmacion.butacas.includes(`${entrada.zona} ${entrada.butaca}`),
  );
  if (compradas.length === 0) return;
  const detalle = [
    ['Evento', confirmacion.evento],
    ['Fecha', formatearFecha(compradas[0].fechaEvento)],
    ['Entradas', String(compradas.length)],
    ['Total pagado', formatearSoles(confirmacion.montoCentimos)],
  ];
  document.getElementById('pago-numero').textContent = confirmacion.pagoId;
  document.getElementById('detalle-pago').replaceChildren(...detalle.map(filaDetalle));
  document.getElementById('codigos').replaceChildren(...compradas.map(codigoEntrada));
  document.getElementById('confirmacion').classList.remove('oculto');
  document.getElementById('tablero').classList.add('oculto');
}

async function cargarEntradas() {
  const usuario = await pintarSesion();
  if (!usuario) {
    window.location.href = '/ingresar.html?volver=%2Fentradas.html';
    return;
  }
  const entradas = await pedir('/api/v1/entradas');
  if (entradas.length === 0) {
    mostrarMensaje(document.getElementById('mensaje'), 'Todavía no tienes entradas.', 'exito');
  }
  pintarTablero(usuario, entradas);
  const confirmacion = leerConfirmacion();
  if (confirmacion) pintarConfirmacion(confirmacion, entradas);
}

iniciarPagina(cargarEntradas);
