'use strict';

function detalleEntrada(entrada) {
  const detalle = crear('div', 'boleto-datos');
  const ubicacion = crear('dl', 'ubicacion');
  for (const [titulo, valor] of [
    ['Zona', entrada.zona],
    ['Butaca', entrada.butaca],
  ]) {
    const dato = crear('div');
    dato.append(crear('dt', '', titulo), crear('dd', '', valor));
    ubicacion.append(dato);
  }
  detalle.append(
    crear('h2', '', entrada.evento),
    datoConIcono('p', 'reloj', formatearFecha(entrada.fechaEvento)),
    datoConIcono('p', 'lugar', entrada.recinto),
    ubicacion,
  );
  return detalle;
}

function tarjetaEntrada(entrada) {
  const tarjeta = crear('article', 'tarjeta boleto');
  const qr = crear('img', 'qr');
  qr.src = `/api/v1/entradas/${entrada.entradaId}/qr`;
  qr.alt = `Código QR de la entrada ${entrada.zona} ${entrada.butaca}`;
  qr.width = 160;
  qr.height = 160;
  const talon = crear('div', 'talon');
  talon.append(qr, crear('span', 'estado publicado', 'Confirmada'));
  tarjeta.append(arteEvento(entrada.evento), detalleEntrada(entrada), talon);
  return tarjeta;
}

async function cargarEntradas() {
  const mensaje = document.getElementById('mensaje');
  const usuario = await pintarSesion();
  if (!usuario) {
    window.location.href = '/ingresar.html?volver=%2Fentradas.html';
    return;
  }
  const entradas = await pedir('/api/v1/entradas');
  if (entradas.length === 0) {
    mostrarMensaje(mensaje, 'Todavía no tienes entradas.', 'exito');
  }
  document.getElementById('entradas').replaceChildren(...entradas.map(tarjetaEntrada));
}

cargarEntradas().catch((error) =>
  mostrarMensaje(document.getElementById('mensaje'), error.message, 'error'),
);
