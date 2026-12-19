import { reactive } from 'vue'
import { rs, leerJson, escribirJson, borrar } from './rs.js'
import { leerPublicoJson, listarPublico } from './publico.js'
import { claveUsuario } from './partidas.js'
import { notificarNuevoSeguidor } from './eventos.js'

// Lista de personas a las que sigo (mis contactos / amigos). Vive en mi parte
// privada: playgamic/siguiendo.json. Es simplemente una lista mía; no hace falta
// que la otra persona acepte nada.
const RUTA = 'playgamic/siguiendo.json'
const SEGUIDORES = 'public/playgamic/seguidores'
const SIGUIENDO_PUBLICO = 'public/playgamic/siguiendo'
const almacenIndice = () => String(rs.almacenes.servidor?.direccion || '').toLowerCase()
const miDireccion = () => String(rs.almacenes.usuario?.direccion || '').toLowerCase()

export const siguiendo = reactive([])

export function normalizar(direccion) {
  return String(direccion || '').trim().toLowerCase()
}

export function sigo(direccion) {
  const d = normalizar(direccion)
  return siguiendo.some((x) => x.direccion === d)
}

async function guardarSeguimientoPublico(destino, alias = '', desde = '') {
  const mi = miDireccion()
  if (!mi || !destino || !almacenIndice()) return
  const doc = {
    v: 1, de: mi, a: destino, alias: String(alias || ''), desde: String(desde || new Date().toISOString()),
  }
  // Índice por seguido (quién me sigue) y por seguidor (a quién sigo).
  try {
    await escribirJson('servidor', `${SEGUIDORES}/${claveUsuario(destino)}/${claveUsuario(mi)}.json`, doc)
  } catch (e) { /* sin permiso del indexador */ }
  try {
    await escribirJson('servidor', `${SIGUIENDO_PUBLICO}/${claveUsuario(mi)}/${claveUsuario(destino)}.json`, doc)
  } catch (e) { /* sin permiso del indexador */ }
}

async function borrarSeguimientoPublico(destino) {
  const mi = miDireccion()
  if (!mi || !destino || !almacenIndice()) return
  try {
    await borrar('servidor', `${SEGUIDORES}/${claveUsuario(destino)}/${claveUsuario(mi)}.json`)
  } catch (e) { /* nada */ }
  try {
    await borrar('servidor', `${SIGUIENDO_PUBLICO}/${claveUsuario(mi)}/${claveUsuario(destino)}.json`)
  } catch (e) { /* nada */ }
}

// Personas a las que sigue esta dirección (registro público en el indexador).
export async function leerSiguiendo(direccion) {
  const d = normalizar(direccion)
  if (!d || !almacenIndice()) return []
  const carpeta = `${SIGUIENDO_PUBLICO}/${claveUsuario(d)}`
  const items = await listarPublico(almacenIndice(), carpeta)
  const out = []
  for (const nombre of Object.keys(items)) {
    if (!nombre.endsWith('.json')) continue
    try {
      const doc = await leerPublicoJson(almacenIndice(), `${carpeta}/${nombre}`)
      const a = normalizar(doc?.a)
      if (a && a !== d) out.push({ direccion: a, alias: String(doc.alias || ''), desde: String(doc.desde || '') })
    } catch (e) { /* ilegible */ }
  }
  out.sort((a, b) => String(b.desde).localeCompare(String(a.desde)))
  return out
}

// Personas que siguen a esta dirección (registro público en el indexador).
export async function leerSeguidores(direccion) {
  const d = normalizar(direccion)
  if (!d || !almacenIndice()) return []
  const carpeta = `${SEGUIDORES}/${claveUsuario(d)}`
  const items = await listarPublico(almacenIndice(), carpeta)
  const out = []
  for (const nombre of Object.keys(items)) {
    if (!nombre.endsWith('.json')) continue
    try {
      const doc = await leerPublicoJson(almacenIndice(), `${carpeta}/${nombre}`)
      const de = normalizar(doc?.de)
      if (de && de !== d) out.push({ direccion: de, alias: String(doc.alias || ''), desde: String(doc.desde || '') })
    } catch (e) { /* ilegible */ }
  }
  out.sort((a, b) => String(b.desde).localeCompare(String(a.desde)))
  return out
}

export async function cargarSiguiendo() {
  if (!rs.almacenes.usuario?.token) return
  try {
    const { documento } = await leerJson('usuario', RUTA)
    const lista = Array.isArray(documento?.siguiendo) ? documento.siguiendo : []
    siguiendo.splice(
      0,
      siguiendo.length,
      ...lista
        .filter((x) => x && typeof x.direccion === 'string' && x.direccion.includes('@'))
        .map((x) => ({ direccion: normalizar(x.direccion), alias: String(x.alias || ''), desde: String(x.desde || '') }))
    )
    // Mantiene al día el registro público de a quién sigo (para "quién me sigue").
    await Promise.all(siguiendo.map((x) => guardarSeguimientoPublico(x.direccion, x.alias, x.desde)))
  } catch (e) { /* sin lista todavía */ }
}

export async function alternarSeguir(direccion, alias = '') {
  const d = normalizar(direccion)
  if (!d) return false
  const i = siguiendo.findIndex((x) => x.direccion === d)
  let nuevo = null
  if (i >= 0) siguiendo.splice(i, 1)
  else {
    nuevo = { direccion: d, alias: String(alias || ''), desde: new Date().toISOString() }
    siguiendo.push(nuevo)
  }
  await escribirJson('usuario', RUTA, { v: 1, siguiendo: [...siguiendo], actualizado: new Date().toISOString() })
  if (nuevo) {
    await guardarSeguimientoPublico(nuevo.direccion, nuevo.alias, nuevo.desde)
    notificarNuevoSeguidor(nuevo.direccion, miDireccion()).catch(() => {})
  } else await borrarSeguimientoPublico(d)
  return sigo(d)
}
