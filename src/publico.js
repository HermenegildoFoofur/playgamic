import { rs, leerJson, listar, leerBinario, escribirJson, escribirBinario, borrar, descubrir, SERVIDOR_POR_DEFECTO } from './rs.js'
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

const almacenIndice = () => String(rs.almacenes.servidor?.direccion || SERVIDOR_POR_DEFECTO).toLowerCase()

// Réplica pública de almacenes que no sirven /public sin token (p. ej. 5apps):
// viven en la parte pública del indexador, en public/playgamic/reflejo/<clave>/.
function claveEspejo(direccion) {
  return String(direccion || '').toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
}

function rutaEspejo(direccion, ruta, esCarpeta = false) {
  const limpia = String(ruta || '').replace(/^\/+/, '').replace(/\/{2,}/g, '/')
  if (!limpia.startsWith('public/playgamic/')) return ''
  const resto = limpia.slice('public/playgamic/'.length).replace(/\/+$/, '')
  const sufijo = esCarpeta ? '/' : ''
  return `public/playgamic/reflejo/${claveEspejo(direccion)}/${resto}${sufijo}`
}

async function leerEspejoJson(direccion, ruta) {
  try {
    const d = String(direccion || '').trim().toLowerCase()
    if (!d || d === almacenIndice()) return null
    const esp = rutaEspejo(d, ruta)
    if (!esp) return null
    const href = await hrefDe(almacenIndice())
    const r = await fetchPublico(`${href}/${esp}`)
    if (!r.ok) return null
    return await r.json()
  } catch (e) {
    return null
  }
}

async function leerEspejoBlob(direccion, ruta) {
  try {
    const d = String(direccion || '').trim().toLowerCase()
    if (!d || d === almacenIndice()) return null
    const esp = rutaEspejo(d, ruta)
    if (!esp) return null
    const href = await hrefDe(almacenIndice())
    const r = await fetchPublico(`${href}/${esp}`)
    if (!r.ok) return null
    return await r.blob()
  } catch (e) {
    return null
  }
}

async function listarEspejo(direccion, carpeta) {
  try {
    const d = String(direccion || '').trim().toLowerCase()
    if (!d || d === almacenIndice()) return {}
    const esp = rutaEspejo(d, carpeta, true)
    if (!esp) return {}
    const href = await hrefDe(almacenIndice())
    const r = await fetchPublico(`${href}/${esp}`, { headers: { Accept: 'application/ld+json' } })
    if (!r.ok) return {}
    const cuerpo = await r.json()
    return { ...(cuerpo.items || {}), ...(cuerpo.folders || {}) }
  } catch (e) {
    return {}
  }
}

export async function leerPublicoJson(direccion, ruta) {
  const limpia = String(ruta || '').replace(/^\/+/, '').replace(/\/{2,}/g, '/')
  try {
    const href = await hrefDe(direccion)
    const r = await fetchPublico(`${href}/${limpia}`)
    if (r.ok) return await r.json()
  } catch (e) { /* se prueba la réplica */ }
  // Si es mi propio almacén y no sirve /public sin token, puedo leerlo con mi token.
  const d = String(direccion || '').trim().toLowerCase()
  if (d && d === String(rs.almacenes.usuario?.direccion || '').toLowerCase()) {
    try {
      const { documento } = await leerJson('usuario', limpia)
      if (documento) return documento
    } catch (e) { /* seguimos con la réplica */ }
  }
  return leerEspejoJson(direccion, ruta)
}

export async function leerPublicoBlob(direccion, ruta) {
  try {
    const href = await hrefDe(direccion)
    const limpia = String(ruta || '').replace(/^\/+/, '').replace(/\/{2,}/g, '/')
    const r = await fetchPublico(`${href}/${limpia}`)
    if (r.ok) return await r.blob()
  } catch (e) { /* se prueba la réplica */ }
  return leerEspejoBlob(direccion, ruta)
}

// Listado anónimo de una carpeta pública: devuelve un mapa nombre → metadatos
// (ficheros y subcarpetas; en carpetas el valor es '').
export async function listarPublico(direccion, carpeta) {
  let items = {}
  try {
    const href = await hrefDe(direccion)
    const limpia = String(carpeta || '').replace(/^\/+/, '').replace(/\/+$/, '')
    const r = await fetchPublico(`${href}/${limpia}/`, { headers: { Accept: 'application/ld+json' } })
    if (r.ok) {
      const cuerpo = await r.json()
      items = { ...(cuerpo.items || {}), ...(cuerpo.folders || {}) }
    }
  } catch (e) { /* se prueba la réplica */ }
  if (Object.keys(items).length) return items
  const d = String(direccion || '').trim().toLowerCase()
  if (d && d === String(rs.almacenes.usuario?.direccion || '').toLowerCase()) {
    try {
      const conToken = await listar('usuario', carpeta)
      if (Object.keys(conToken || {}).length) return conToken
    } catch (e) { /* seguimos con la réplica */ }
  }
  return listarEspejo(direccion, carpeta)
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
