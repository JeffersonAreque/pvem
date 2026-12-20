'use strict';

function tarjetaEntrada(entrada) {
  const tarjeta = crear('article', 'tarjeta entrada');
  const qr = crear('img', 'qr');
  qr.src = `/api/v1/entradas/${entrada.entradaId}/qr`;
  qr.alt = `Código QR de la entrada ${entrada.zona} ${entrada.butaca}`;
  qr.width = 160;
  qr.height = 160;
  tarjeta.append(
    crear('h2', '', entrada.evento),
    crear('p', 'dato', `${entrada.recinto} · ${formatearFecha(entrada.fechaEvento)}`),
    crear('p', 'precio', `Zona ${entrada.zona} · Butaca ${entrada.butaca}`),
    qr,
  );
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
