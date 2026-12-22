'use strict';

const eventoPago = new URLSearchParams(window.location.search).get('evento');
// RNF-08: la misma clave se reutiliza en cada reintento de esta compra
const CLAVE_ALMACEN = `pvem_pago_${eventoPago}`;
const mensajePago = document.getElementById('mensaje');

function clavePago() {
  let clave = sessionStorage.getItem(CLAVE_ALMACEN);
  if (!clave) {
    clave = crypto.randomUUID();
    sessionStorage.setItem(CLAVE_ALMACEN, clave);
  }
  return clave;
}

// Datos que muestra la confirmacion en /entradas.html; nunca incluye los de la tarjeta
const compraActual = { evento: '', butacas: [] };

async function cargarNombreEvento() {
  const evento = await pedir(`/api/v1/eventos/${encodeURIComponent(eventoPago)}`);
  compraActual.evento = evento.nombre;
  document.getElementById('resumen-evento').textContent =
    `${evento.nombre} · ${evento.recinto} · ${formatearFecha(evento.fechaEvento)}`;
}

function guardarConfirmacion(pago) {
  sessionStorage.setItem(
    'pvem_confirmacion',
    JSON.stringify({ ...compraActual, pagoId: pago.pagoId, montoCentimos: pago.montoCentimos }),
  );
}

async function cargarResumen() {
  document.getElementById('volver').href = `/evento.html?id=${encodeURIComponent(eventoPago)}`;
  const { reservas, totalCentimos } = await pedir(
    `/api/v1/reservas?eventoId=${encodeURIComponent(eventoPago)}`,
  );
  const lista = reservas.map((reserva) =>
    crear(
      'li',
      '',
      `${reserva.zona} ${reserva.codigo} · ${formatearSoles(reserva.precioCentimos)}`,
    ),
  );
  compraActual.butacas = reservas.map((reserva) => `${reserva.zona} ${reserva.codigo}`);
  document.getElementById('resumen').replaceChildren(...lista);
  document.getElementById('total').textContent = formatearSoles(totalCentimos);
  document.getElementById('pagar').disabled = reservas.length === 0;
  iniciarContador(eventoPago, reservas, () => {
    mostrarMensaje(mensajePago, 'Venció el tiempo de una reserva.', 'error');
    cargarResumen().catch((error) => mostrarMensaje(mensajePago, error.message, 'error'));
  });
}

async function esperarConfirmacion(pagoId) {
  for (let intento = 0; intento < 30; intento += 1) {
    const pago = await pedir(`/api/v1/pagos/${pagoId}`);
    if (pago.estado === 'confirmado') {
      sessionStorage.removeItem(CLAVE_ALMACEN);
      guardarConfirmacion(pago);
      window.location.href = '/entradas.html';
      return;
    }
    if (pago.estado === 'conflicto') {
      throw new Error('Una de tus butacas ya fue vendida. Tu pago será devuelto.');
    }
    await new Promise((resolver) => setTimeout(resolver, 1000));
  }
  mostrarMensaje(mensajePago, 'El pago fue aprobado; tus entradas se están emitiendo.', 'exito');
}

async function pagar(datos) {
  const respuesta = await fetch('/api/v1/pagos', {
    method: 'POST',
    headers: await cabecerasSeguras('POST', {
      'Content-Type': 'application/json',
      'Idempotency-Key': clavePago(),
    }),
    body: JSON.stringify({
      eventoId: eventoPago,
      tarjeta: {
        numero: String(datos.get('numero')).replaceAll(' ', ''),
        vencimiento: datos.get('vencimiento'),
        cvv: datos.get('cvv'),
      },
    }),
  });
  const pago = await respuesta.json().catch(() => ({}));
  if (respuesta.status === 202) {
    mostrarMensaje(
      mensajePago,
      'El procesador no respondió. Tu reserva se mantiene: vuelve a intentar.',
      'error',
    );
    return;
  }
  if (!respuesta.ok) {
    throw new Error(
      pago.estado === 'rechazado' ? 'El pago fue rechazado.' : pago.error || 'No se pudo pagar.',
    );
  }
  mostrarMensaje(mensajePago, 'Pago aprobado. Emitiendo tus entradas…', 'exito');
  await esperarConfirmacion(pago.pagoId);
}

document.getElementById('formulario-pago').addEventListener('submit', (evento) => {
  evento.preventDefault();
  const boton = document.getElementById('pagar');
  boton.disabled = true;
  pagar(new FormData(evento.target))
    .catch((error) => mostrarMensaje(mensajePago, error.message, 'error'))
    .finally(() => {
      boton.disabled = false;
    });
});

pintarSesion().catch(() => undefined);
cargarNombreEvento().catch(() => undefined);
cargarResumen().catch((error) => mostrarMensaje(mensajePago, error.message, 'error'));
