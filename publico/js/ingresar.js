'use strict';

// Solo rutas del mismo sitio: evita usar el parametro para redirigir a otro dominio
function destino() {
  const volver = new URLSearchParams(window.location.search).get('volver') || '/';
  return volver.startsWith('/') && !volver.startsWith('//') ? volver : '/';
}

document.getElementById('formulario').addEventListener('submit', async (evento) => {
  evento.preventDefault();
  const datos = new FormData(evento.target);
  const mensaje = document.getElementById('mensaje');
  try {
    const { usuario } = await pedir('/api/v1/sesiones', {
      method: 'POST',
      body: JSON.stringify({ correo: datos.get('correo'), clave: datos.get('clave') }),
    });
    window.location.href = usuario.rol === 'administrador' ? '/administracion.html' : destino();
  } catch (error) {
    mostrarMensaje(mensaje, error.message, 'error');
  }
});

pintarSesion();
