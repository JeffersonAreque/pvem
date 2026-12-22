'use strict';

// DEF-2026-0008: se resuelve la ruta con el mismo analizador del navegador y solo se acepta
// si el origen sigue siendo este sitio. Se navega a la URL absoluta ya verificada: devolver
// solo la ruta permitiria que "/.//otro-sitio" se volviera a leer como "//otro-sitio".
function destino() {
  const volver = new URLSearchParams(window.location.search).get('volver') || '/';
  try {
    const url = new URL(volver, window.location.origin);
    return url.origin === window.location.origin ? url.href : '/';
  } catch {
    return '/';
  }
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

document.getElementById('ver-clave').addEventListener('click', (evento) => {
  const campo = document.getElementById('clave');
  const oculta = campo.type === 'password';
  campo.type = oculta ? 'text' : 'password';
  evento.target.textContent = oculta ? 'Ocultar' : 'Mostrar';
});

iniciarPagina(pintarSesion);
