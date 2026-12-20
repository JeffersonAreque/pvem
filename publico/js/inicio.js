'use strict';

function tarjetaEvento(evento) {
  const tarjeta = crear('article', 'tarjeta');
  tarjeta.append(
    crear('h2', '', evento.nombre),
    crear('p', 'dato', `${evento.recinto} · ${evento.ciudad}`),
    crear('p', 'dato', formatearFecha(evento.fechaEvento)),
    crear('p', 'precio', `Desde ${formatearSoles(evento.precioDesdeCentimos)}`),
  );
  const enlace = crear('a', 'boton', 'Ver zonas y butacas');
  enlace.href = `/evento.html?id=${encodeURIComponent(evento.id)}`;
  tarjeta.append(enlace);
  return tarjeta;
}

async function cargarEventos() {
  const lista = document.getElementById('eventos');
  const mensaje = document.getElementById('mensaje');
  try {
    const eventos = await pedir('/api/v1/eventos');
    if (eventos.length === 0) {
      mostrarMensaje(mensaje, 'No hay eventos a la venta por ahora.', 'exito');
    }
    lista.replaceChildren(...eventos.map(tarjetaEvento));
  } catch (error) {
    mostrarMensaje(mensaje, error.message, 'error');
  }
}

iniciarPagina(pintarSesion);
iniciarPagina(cargarEventos);
