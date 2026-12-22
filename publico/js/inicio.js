'use strict';

const EVENTO_DESTACADO = 'Festival Rock Andino 2027';

function enlaceEvento(evento, texto) {
  const enlace = crear('a', 'boton', texto);
  enlace.href = `/evento.html?id=${encodeURIComponent(evento.id)}`;
  return enlace;
}

function pintarDestacado(eventos) {
  const evento = eventos.find(({ nombre }) => nombre === EVENTO_DESTACADO) ?? eventos[0];
  if (!evento) return;
  document.getElementById('destacado').prepend(arteEvento(evento.nombre));
  const datos = crear('div', 'datos');
  datos.append(
    datoConIcono('p', 'reloj', formatearFecha(evento.fechaEvento)),
    datoConIcono('p', 'lugar', `${evento.recinto} · ${evento.ciudad}`),
  );
  const compra = crear('div', 'destacado-compra');
  compra.append(enlaceEvento(evento, 'Comprar entradas'), precioDesde(evento.precioDesdeCentimos));
  document.getElementById('destacado-datos').append(crear('h2', '', evento.nombre), datos, compra);
}

function tarjetaEvento(evento) {
  const tarjeta = crear('article', 'tarjeta evento');
  const portada = crear('div', 'portada');
  portada.append(
    arteEvento(evento.nombre),
    crear('span', 'ciudad', evento.ciudad),
    bloqueFecha(evento.fechaEvento),
  );
  tarjeta.append(
    portada,
    crear('h3', '', evento.nombre),
    datoConIcono('p', 'lugar', evento.recinto),
    datoConIcono('p', 'reloj', formatearFecha(evento.fechaEvento)),
    precioDesde(evento.precioDesdeCentimos),
    enlaceEvento(evento, 'Ver zonas y butacas'),
  );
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
    pintarDestacado(eventos);
    lista.replaceChildren(...eventos.map(tarjetaEvento));
  } catch (error) {
    mostrarMensaje(mensaje, error.message, 'error');
  }
}

iniciarPagina(pintarSesion);
iniciarPagina(cargarEventos);
