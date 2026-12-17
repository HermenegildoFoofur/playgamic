import { reactive } from 'vue'
import { tarjetaDe, avatarPublicoDe } from './publico.js'

// Caché compartida de tarjetas públicas de jugadores (nombre, ciudad y avatar).
// Se lee de public/playgamic/… de cada almacén sin token, una sola vez por persona.
export const jugadores = reactive({})
const enCurso = new Map()

function clave(direccion) {
  return String(direccion || '').trim().toLowerCase()
}

export function jugadorDe(direccion) {
  return jugadores[clave(direccion)] || null
}

// URL limpia del perfil público: /jugador/<servidor>/<usuario> (sin @ en la ruta).
export function rutaPerfil(direccion) {
  const d = clave(direccion)
  const [usuario, ...resto] = d.split('@')
  const host = resto.join('@')
  if (!usuario || !host) return '/'
  return `/jugador/${encodeURIComponent(host)}/${encodeURIComponent(usuario)}`
}

export function rutaMensaje(direccion) {
  const d = clave(direccion)
  const [usuario, ...resto] = d.split('@')
  const host = resto.join('@')
  if (!usuario || !host) return '/'
  return `/mensaje/${encodeURIComponent(host)}/${encodeURIComponent(usuario)}`
}

export function inicialDe(direccion) {
  const j = jugadorDe(direccion)
  const nombre = (j && j.nombre) || String(direccion || '').split('@')[0] || '?'
  return nombre.charAt(0).toUpperCase()
}

export function cargarJugador(direccion) {
  const d = clave(direccion)
  if (!d) return Promise.resolve(null)
  if (jugadores[d] && jugadores[d].cargado) return Promise.resolve(jugadores[d])
  if (enCurso.has(d)) return enCurso.get(d)
  jugadores[d] = { nombre: d.split('@')[0], ciudad: '', avatarUrl: '', avatarPreset: '', avatarFondo: '', fondoPerfil: '', fondoImagen: '', existe: false, cargado: false }
  const promesa = (async () => {
    try {
      const [tarjeta, blob] = await Promise.all([tarjetaDe(d), avatarPublicoDe(d)])
      jugadores[d] = {
        nombre: (tarjeta && tarjeta.nombre) || d.split('@')[0],
        ciudad: (tarjeta && tarjeta.ciudad) || '',
        avatarPreset: (tarjeta && tarjeta.avatarPreset) || '',
        avatarFondo: (tarjeta && tarjeta.avatarFondo) || '',
        fondoPerfil: (tarjeta && tarjeta.fondoPerfil) || '',
        fondoImagen: (tarjeta && tarjeta.fondoImagen) || '',
        avatarUrl: blob ? URL.createObjectURL(blob) : '',
        existe: Boolean(tarjeta) || Boolean(blob),
        cargado: true,
      }
    } catch (e) {
      jugadores[d] = { ...jugadores[d], cargado: true }
    } finally {
      enCurso.delete(d)
    }
    return jugadores[d]
  })()
  enCurso.set(d, promesa)
  return promesa
}

export function olvidarJugador(direccion) {
  const d = clave(direccion)
  if (d) delete jugadores[d]
  enCurso.delete(d)
}
