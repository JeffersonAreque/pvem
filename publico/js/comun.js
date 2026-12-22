'use strict';

// Los montos llegan en centimos enteros; se formatean sin aritmetica de coma flotante
function formatearSoles(centimos) {
  const soles = Math.trunc(centimos / 100);
  const resto = String(centimos % 100).padStart(2, '0');
  return `S/ ${soles.toLocaleString('es-PE')}.${resto}`;
}

function formatearFecha(texto) {
  const [fecha, hora] = texto.split('T');
  const [anio, mes, dia] = fecha.split('-');
  return `${dia}/${mes}/${anio}, ${hora} h`;
}

// Token contra CSRF: se pide una vez por pagina y se envia en cada solicitud que modifica datos
let tokenCsrfPendiente = null;

function tokenCsrf() {
  if (!tokenCsrfPendiente) {
    tokenCsrfPendiente = fetch('/api/v1/csrf')
      .then((respuesta) => respuesta.json())
      .then((cuerpo) => cuerpo.token);
  }
  return tokenCsrfPendiente;
}

async function cabecerasSeguras(metodo, cabeceras) {
  if (!metodo || metodo === 'GET') return cabeceras;
  return { ...cabeceras, 'X-CSRF-Token': await tokenCsrf() };
}

// Copia el token en los campos ocultos de los formularios de la pagina
function completarFormularios() {
  const campos = document.querySelectorAll('input.token-csrf');
  if (campos.length === 0) return;
  tokenCsrf()
    .then((token) => campos.forEach((campo) => (campo.value = token)))
    .catch(() => undefined);
}

async function pedir(url, opciones = {}) {
  const respuesta = await fetch(url, {
    ...opciones,
    // Fastify rechaza un cuerpo JSON vacio: la cabecera va solo si hay cuerpo
    headers: await cabecerasSeguras(opciones.method, {
      ...(opciones.body ? { 'Content-Type': 'application/json' } : {}),
      ...(opciones.headers || {}),
    }),
  });
  if (respuesta.status === 204) return null;
  const cuerpo = await respuesta.json().catch(() => ({}));
  if (!respuesta.ok) {
    const error = new Error(cuerpo.error || 'No se pudo completar la operación');
    error.codigo = respuesta.status;
    throw error;
  }
  return cuerpo;
}

function crear(etiqueta, clase, texto) {
  const elemento = document.createElement(etiqueta);
  if (clase) elemento.className = clase;
  if (texto !== undefined) elemento.textContent = texto;
  return elemento;
}

const SVG = 'http://www.w3.org/2000/svg';
const MESES = 'ENE FEB MAR ABR MAY JUN JUL AGO SEP OCT NOV DIC'.split(' ');

function icono(nombre) {
  const dibujo = document.createElementNS(SVG, 'svg');
  dibujo.setAttribute('class', 'icono');
  dibujo.setAttribute('aria-hidden', 'true');
  const uso = document.createElementNS(SVG, 'use');
  uso.setAttribute('href', `/img/iconos.svg#${nombre}`);
  dibujo.append(uso);
  return dibujo;
}

function datoConIcono(etiqueta, nombre, texto) {
  const dato = crear(etiqueta, 'dato');
  dato.append(icono(nombre), crear('span', '', texto));
  return dato;
}

// Dia y mes destacados; la fecha completa va aparte, como texto
function bloqueFecha(texto) {
  const [, mes, dia] = texto.split('T')[0].split('-');
  const bloque = crear('div', 'fecha');
  bloque.setAttribute('aria-hidden', 'true');
  bloque.append(crear('strong', '', dia), crear('span', '', MESES[Number(mes) - 1]));
  return bloque;
}

// Ilustracion por nombre: el id de un evento cambia de una base a otra
const ARTES = {
  'Festival Rock Andino 2027': 'rock',
  'Final de la Liga Nacional de Voleibol': 'voleibol',
  'Clásico del Sur: Melgar contra Cienciano': 'clasico',
  'Noche de Cumbia Amazónica': 'cumbia',
  'El Lago de los Cisnes · Ballet Nacional': 'ballet',
  'Gran Noche de Stand-up': 'standup',
  'Superclásico del Fútbol Peruano': 'futbol',
  'Gala de Marinera Norteña': 'marinera',
  'La Casa de Bernarda Alba': 'teatro',
  'Festival Amazónico de Música': 'amazonia',
  'Noche de Salsa del Callao': 'salsa',
  'Concierto Sinfónico de Fiestas Patrias': 'sinfonico',
};

// Los eventos creados desde el panel toman una ilustracion segun el largo de su nombre
function arteEvento(nombre) {
  const disponibles = Object.values(ARTES);
  const imagen = crear('img', 'arte');
  imagen.src = `/img/arte/${ARTES[nombre] ?? disponibles[nombre.length % disponibles.length]}.svg`;
  imagen.alt = '';
  return imagen;
}

function precioDesde(centimos) {
  const precio = crear('p', 'precio', 'Desde ');
  precio.append(crear('strong', '', formatearSoles(centimos)));
  return precio;
}

function filaReserva(reserva) {
  const fila = crear('li');
  fila.append(
    crear('span', '', `${reserva.zona} ${reserva.codigo}`),
    ' ',
    crear('strong', '', formatearSoles(reserva.precioCentimos)),
  );
  return fila;
}

function mostrarMensaje(contenedor, texto, tipo) {
  contenedor.textContent = texto;
  contenedor.className = `mensaje ${tipo}`;
}

// Punto de entrada de cada pagina: un error no previsto se muestra en lugar de perderse
function iniciarPagina(tarea) {
  tarea().catch((error) => {
    const contenedor = document.getElementById('mensaje');
    if (contenedor) mostrarMensaje(contenedor, error.message, 'error');
  });
}

async function pintarSesion() {
  const zona = document.getElementById('sesion');
  if (!zona) return null;
  zona.replaceChildren();
  try {
    const { usuario } = await pedir('/api/v1/sesiones/actual');
    zona.append(crear('span', '', usuario.nombre));
    const enlace =
      usuario.rol === 'administrador'
        ? crear('a', '', 'Administración')
        : crear('a', '', 'Mis entradas');
    enlace.href = usuario.rol === 'administrador' ? '/administracion.html' : '/entradas.html';
    zona.append(enlace);
    const salir = crear('a', '', 'Salir');
    salir.href = '#';
    salir.addEventListener('click', async (evento) => {
      evento.preventDefault();
      await pedir('/api/v1/sesiones/actual', { method: 'DELETE' });
      window.location.href = '/';
    });
    zona.append(salir);
    return usuario;
  } catch {
    const ingresar = crear('a', '', 'Ingresar');
    ingresar.href = '/ingresar.html';
    zona.append(ingresar);
    return null;
  }
}

completarFormularios();
