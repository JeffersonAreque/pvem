'use strict';

const NOMBRE_FESTIVAL = 'Festival Rock Andino 2027';

function rutaEvento(evento) {
  return `/evento.html?id=${encodeURIComponent(evento.id)}`;
}

function filaEvento(evento) {
  const fila = crear('article', 'fila-evento');
  const foto = crear('img');
  foto.src = fotoEvento(evento.id, '-mini');
  foto.alt = '';
  foto.width = 560;
  foto.height = 560;
  foto.loading = 'lazy';
  const datos = crear('div', 'datos');
  const enlace = crear('a', 'boton', 'Ver zonas y butacas');
  enlace.href = rutaEvento(evento);
  datos.append(
    crear('p', '', formatearFecha(evento.fechaEvento)),
    crear('p', '', `${evento.recinto} · ${evento.ciudad}`),
    crear('p', 'precio', `Desde ${formatearSoles(evento.precioDesdeCentimos)}`),
    enlace,
  );
  fila.append(foto, crear('h3', '', evento.nombre), datos);
  return fila;
}

function pintarPrecio(zona) {
  const insignia = document.querySelector(`[data-precio-zona="${zona.nombre}"]`);
  if (!insignia) return;
  insignia.textContent = formatearSoles(zona.precioCentimos);
  insignia.classList.remove('oculto');
}

// La portada presenta el festival: enlaza su compra y toma los precios del catalogo
async function destacarFestival(eventos) {
  const festival = eventos.find((evento) => evento.nombre === NOMBRE_FESTIVAL);
  if (!festival) return;
  document.getElementById('comprar-festival').href = rutaEvento(festival);
  const { zonas } = await pedir(`/api/v1/eventos/${encodeURIComponent(festival.id)}`);
  zonas.forEach(pintarPrecio);
}

async function cargarEventos() {
  const lista = document.getElementById('eventos');
  const mensaje = document.getElementById('mensaje');
  try {
    const eventos = await pedir('/api/v1/eventos');
    if (eventos.length === 0) {
      mostrarMensaje(mensaje, 'No hay eventos a la venta por ahora.', 'exito');
    }
    lista.replaceChildren(...eventos.map(filaEvento));
    await destacarFestival(eventos);
  } catch (error) {
    mostrarMensaje(mensaje, error.message, 'error');
  }
}

iniciarPagina(pintarSesion);
iniciarPagina(cargarEventos);
