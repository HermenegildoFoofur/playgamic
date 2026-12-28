import { leerJson, leerBinario, escribirJson, escribirBinario, borrar, descubrir } from './rs.js'
import { esPresetValido, esFondoAvatarValido, esFondoPerfilValido, esFondoImagenValido } from './avatares.js'

// Lo público de cada jugador vive en la carpeta public/ de SU almacén, que es
// la que se puede leer sin token: tarjeta (nombre, ciudad), avatar y listas de
// juegos. Lo privado se queda en playgamic/ (solo lo lee quien tiene permiso).
// Se lee primero lo nuevo y, si no está, lo antiguo de playgamic/ (para no
// perder lo que ya hubiera guardado antes del cambio).

export const RUTA_JUGADOR = 'public/playgamic/jugador.json'
export const RUTA_AVATAR = 'public/playgamic/avatar.jpg'
export const RUTA_JUEGOS = 'public/playgamic/juegos.json'

const VIEJO_JUGADOR = 'playgamic/perfil.json'
const VIEJO_AVATAR = 'playgamic/avatar.jpg'
const VIEJO_JUEGOS = 'playgamic/juegos.json'

async function leerObjeto(rutaNueva, rutaVieja) {
  for (const ruta of [rutaNueva, rutaVieja]) {
    try {
      const { documento } = await leerJson('usuario', ruta)
      if (documento && typeof documento === 'object') return documento
    } catch (e) { /* no existe o no es JSON: siguiente */ }
  }
  return null
}

export function leerJugador() {
  return leerObjeto(RUTA_JUGADOR, VIEJO_JUGADOR)
}

export async function guardarJugador(documento) {
  await escribirJson('usuario', RUTA_JUGADOR, documento)
}

export function leerJuegos() {
  return leerObjeto(RUTA_JUEGOS, VIEJO_JUEGOS)
}

export async function guardarJuegos(documento) {
  await escribirJson('usuario', RUTA_JUEGOS, documento)
}

export async function leerAvatar() {
  for (const ruta of [RUTA_AVATAR, VIEJO_AVATAR]) {
    try {
      const blob = await leerBinario('usuario', ruta)
      if (blob) return blob
    } catch (e) { /* siguiente */ }
  }
  return null
}

export async function guardarAvatar(blob) {
  await escribirBinario('usuario', RUTA_AVATAR, blob)
}

export async function borrarAvatar() {
  for (const ruta of [RUTA_AVATAR, VIEJO_AVATAR]) {
    try { await borrar('usuario', ruta) } catch (e) { /* puede no existir */ }
  }
}

// ---- Lectura pública de almacenes ajenos (sin token) ----

const hrefs = new Map()

// fetch con tiempo máximo para que una descarga colgada no bloquee los avisos.
async function fetchPublico(url, opciones = {}, ms = 8000) {
  const ctl = new AbortController()
  const alarma = setTimeout(() => ctl.abort(), ms)
  try {
    return await fetch(url, { ...opciones, signal: ctl.signal })
  } finally {
    clearTimeout(alarma)
  }
}

async function hrefDe(direccion) {
  const d = String(direccion || '').trim().toLowerCase()
  if (hrefs.has(d)) return hrefs.get(d)
  const s = await descubrir(d)
  hrefs.set(d, s.href)
  return s.href
}

export async function leerPublicoJson(direccion, ruta) {
  try {
    const href = await hrefDe(direccion)
    const limpia = String(ruta || '').replace(/^\/+/, '').replace(/\/{2,}/g, '/')
    const r = await fetchPublico(`${href}/${limpia}`)
    if (!r.ok) return null
    return await r.json()
  } catch (e) {
    return null
  }
}

export async function leerPublicoBlob(direccion, ruta) {
  try {
    const href = await hrefDe(direccion)
    const limpia = String(ruta || '').replace(/^\/+/, '').replace(/\/{2,}/g, '/')
    const r = await fetchPublico(`${href}/${limpia}`)
    if (!r.ok) return null
    return await r.blob()
  } catch (e) {
    return null
  }
}

// Listado anónimo de una carpeta pública: devuelve un mapa nombre → metadatos
// (ficheros y subcarpetas; en carpetas el valor es ''). Si el servidor no
// permite listar la carpeta (p. ej. 5apps devuelve 401), se lee el índice
// _indice.json que la app mantiene actualizado al escribir y borrar.
export async function listarPublico(direccion, carpeta) {
  const limpia = String(carpeta || '').replace(/^\/+/, '').replace(/\/+$/, '')
  try {
    const href = await hrefDe(direccion)
    const r = await fetchPublico(`${href}/${limpia}/`, { headers: { Accept: 'application/ld+json' } })
    if (r.ok) {
      const cuerpo = await r.json().catch(() => ({}))
      const items = { ...(cuerpo.items || {}), ...(cuerpo.folders || {}) }
      delete items['_indice.json']
      if (Object.keys(items).length) return items
    }
  } catch (e) { /* se prueba el índice */ }
  try {
    const href = await hrefDe(direccion)
    const r = await fetchPublico(`${href}/${limpia}/_indice.json`)
    if (r.ok) {
      const j = await r.json().catch(() => null)
      if (j && typeof j === 'object') {
        return {
          ...(j.items && typeof j.items === 'object' ? j.items : {}),
          ...(j.folders && typeof j.folders === 'object' ? j.folders : {}),
        }
      }
    }
  } catch (e) { /* sin índice */ }
  return {}
}

const tarjetas = new Map()

export async function tarjetaDe(direccion) {
  const d = String(direccion || '').trim().toLowerCase()
  if (tarjetas.has(d)) return tarjetas.get(d)
  const t = await leerPublicoJson(d, RUTA_JUGADOR)
  if (t && typeof t === 'object') {
    const val = {
      nombre: String(t.nombre || ''),
      ciudad: String(t.ciudad || ''),
      avatarPreset: esPresetValido(t.avatarPreset) ? String(t.avatarPreset) : '',
      avatarFondo: esFondoAvatarValido(t.avatarFondo) ? String(t.avatarFondo).toLowerCase() : '',
      fondoPerfil: esFondoPerfilValido(t.fondoPerfil) ? String(t.fondoPerfil) : '',
      fondoImagen: esFondoImagenValido(t.fondoImagen) ? String(t.fondoImagen) : '',
    }
    tarjetas.set(d, val)
    return val
  }
  return null
}

export function olvidarTarjeta(direccion) {
  tarjetas.delete(String(direccion || '').trim().toLowerCase())
}

export async function avatarPublicoDe(direccion) {
  return leerPublicoBlob(direccion, RUTA_AVATAR)
}
