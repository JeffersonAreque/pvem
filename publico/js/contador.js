'use strict';

// RNF-10: la reserva dura 10 minutos. La API no informa el vencimiento, asi que se cuenta
// desde que esta pestana recibio la confirmacion de cada butaca.
const DURACION_RESERVA_MS = 10 * 60 * 1000;
let relojReserva = null;

function claveVencimientos(eventoId) {
  return `pvem_vence_${eventoId}`;
}

function leerVencimientos(eventoId) {
  return JSON.parse(sessionStorage.getItem(claveVencimientos(eventoId)) || '{}');
}

function anotarVencimiento(eventoId, butacaId) {
  const vencimientos = leerVencimientos(eventoId);
  vencimientos[butacaId] = Date.now() + DURACION_RESERVA_MS;
  sessionStorage.setItem(claveVencimientos(eventoId), JSON.stringify(vencimientos));
}

// La primera butaca que vence manda; null si no se conoce ninguna hora vigente
function primerVencimiento(eventoId, reservas) {
  const vencimientos = leerVencimientos(eventoId);
  const horas = reservas
    .map((reserva) => vencimientos[reserva.butacaId])
    .filter((hora) => hora > Date.now());
  return horas.length > 0 ? Math.min(...horas) : null;
}

function formatearTiempo(segundos) {
  const minutos = String(Math.floor(segundos / 60)).padStart(2, '0');
  return `${minutos}:${String(segundos % 60).padStart(2, '0')}`;
}

// El lector de pantalla recibe un aviso por minuto; los segundos son solo visuales
function avisarTiempo(segundos) {
  const aviso = document.getElementById('contador-aviso');
  const minutos = Math.ceil(segundos / 60);
  const texto = `Tu reserva vence en ${minutos} ${minutos === 1 ? 'minuto' : 'minutos'}.`;
  if (aviso.textContent !== texto) aviso.textContent = texto;
}

function iniciarContador(eventoId, reservas, alVencer) {
  clearInterval(relojReserva);
  const vence = primerVencimiento(eventoId, reservas);
  document.getElementById('contador').classList.toggle('oculto', vence === null);
  if (vence === null) return;
  const pintar = () => {
    const segundos = Math.max(0, Math.ceil((vence - Date.now()) / 1000));
    document.getElementById('contador-tiempo').textContent = formatearTiempo(segundos);
    avisarTiempo(segundos);
    if (segundos === 0) {
      clearInterval(relojReserva);
      alVencer();
    }
  };
  relojReserva = setInterval(pintar, 1000);
  pintar();
}
