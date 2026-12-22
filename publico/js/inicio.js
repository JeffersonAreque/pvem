'use strict';

function tarjetaEvento(evento) {
  const tarjeta = crear('article', `tarjeta evento ${tonoEvento(evento.id)}`);
  const banda = crear('div', 'banda');
  banda.append(bloqueFecha(evento.fechaEvento), icono('boleto'));
  const precio = crear('p', 'precio', 'Desde ');
  precio.append(crear('strong', '', formatearSoles(evento.precioDesdeCentimos)));
  tarjeta.append(
    banda,
    crear('h3', '', evento.nombre),
    datoConIcono('p', 'lugar', `${evento.recinto} · ${evento.ciudad}`),
    datoConIcono('p', 'reloj', formatearFecha(evento.fechaEvento)),
    precio,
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
