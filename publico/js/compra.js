'use strict';

// Flujo de compra en la pagina del evento: sala de espera, reserva y resumen.
// El turno se guarda por pestana para enviarlo con cada reserva.
const compra = {
  turno: sessionStorage.getItem('pvem_turno') || '',
  admitido: false,
  propias: new Set(),
  temporizador: null,
};

function avisoCompra(texto, tipo) {
  mostrarMensaje(document.getElementById('mensaje'), texto, tipo);
}

function celdaButaca(butaca) {
  const propia = compra.propias.has(butaca.id);
  const estado = propia ? 'propia' : butaca.estado;
  const celda = crear(
    'button',
    `butaca ${estado === 'disponible' ? '' : estado}`,
    String(butaca.numero),
  );
  celda.type = 'button';
  celda.title = `Butaca ${butaca.codigo}: ${propia ? 'tu reserva' : butaca.estado}`;
  celda.setAttribute('aria-label', celda.title);
  celda.disabled = !compra.admitido || estado !== 'disponible';
  celda.addEventListener('click', () => {
    reservarButaca(butaca).catch((error) => avisoCompra(error.message, 'error'));
  });
  return celda;
}

async function reservarButaca(butaca) {
  await pedir('/api/v1/reservas', {
    method: 'POST',
    headers: { 'X-Turno': compra.turno },
    body: JSON.stringify({ eventoId, butacaId: butaca.id }),
  });
  anotarVencimiento(eventoId, butaca.id);
  avisoCompra(`Butaca ${butaca.codigo} reservada.`, 'exito');
  await pintarReservas();
  await refrescarZona();
}

async function pintarReservas() {
  const { reservas, totalCentimos } = await pedir(`/api/v1/reservas?eventoId=${eventoId}`);
  compra.propias = new Set(reservas.map((reserva) => reserva.butacaId));
  const lista = reservas.map((reserva) =>
    crear(
      'li',
      '',
      `${reserva.zona} ${reserva.codigo} · ${formatearSoles(reserva.precioCentimos)}`,
    ),
  );
  document.getElementById('lista-reservas').replaceChildren(...lista);
  document.getElementById('total-reservas').textContent = formatearSoles(totalCentimos);
  document.getElementById('ir-pagar').href = `/pago.html?evento=${encodeURIComponent(eventoId)}`;
  document.getElementById('mis-reservas').classList.toggle('oculto', reservas.length === 0);
  iniciarContador(eventoId, reservas, () => {
    reservaVencida().catch((error) => avisoCompra(error.message, 'error'));
  });
}

async function reservaVencida() {
  avisoCompra('Venció el tiempo de una reserva y la butaca quedó libre.', 'error');
  await pintarReservas();
  await refrescarZona();
}

// Numero grande de la fila; el lector de pantalla usa el texto de #estado-cola
function pintarPosicion(estado) {
  document.getElementById('posicion').classList.toggle('oculto', estado.admitido);
  document.getElementById('posicion-numero').textContent = estado.posicion ?? '';
}

function pintarCola(estado) {
  const texto = document.getElementById('estado-cola');
  pintarPosicion(estado);
  compra.admitido = estado.admitido;
  if (estado.admitido) {
    compra.turno = estado.turno;
    sessionStorage.setItem('pvem_turno', estado.turno);
    texto.textContent = 'Es tu turno: elige una zona y selecciona tus butacas.';
    document.getElementById('entrar-cola').classList.add('oculto');
    return;
  }
  // RNF-12: la posicion se actualiza sola cada pocos segundos
  const espera = `Estás en la sala de espera. Posición: ${estado.posicion}. Se actualiza cada ${estado.actualizarEnSeg} s.`;
  // Solo se reescribe si cambia, para que aria-live no repita la misma posicion
  if (texto.textContent !== espera) texto.textContent = espera;
  compra.temporizador = setTimeout(() => {
    consultarCola().catch((error) => avisoCompra(error.message, 'error'));
  }, estado.actualizarEnSeg * 1000);
}

async function consultarCola() {
  pintarCola(await pedir(`/api/v1/eventos/${eventoId}/cola`));
  if (compra.admitido) {
    await pintarReservas();
    await refrescarZona();
  }
}

async function entrarCola() {
  const usuario = await pedirSesion();
  if (!usuario) {
    const volver = `${window.location.pathname}${window.location.search}`;
    window.location.href = `/ingresar.html?volver=${encodeURIComponent(volver)}`;
    return;
  }
  pintarCola(await pedir(`/api/v1/eventos/${eventoId}/cola`, { method: 'POST' }));
  if (compra.admitido) await consultarCola();
}

async function pedirSesion() {
  try {
    return (await pedir('/api/v1/sesiones/actual')).usuario;
  } catch {
    return null;
  }
}

document.getElementById('entrar-cola').addEventListener('click', () => {
  entrarCola().catch((error) => avisoCompra(error.message, 'error'));
});

// Si el comprador ya estaba en la cola (por ejemplo, tras recargar), retoma su estado
async function retomarCola() {
  if (!(await pedirSesion())) return;
  const estado = await pedir(`/api/v1/eventos/${eventoId}/cola`);
  if (estado.enCola) {
    pintarCola(estado);
    if (compra.admitido) await pintarReservas();
  }
}

retomarCola().catch(() => undefined);
