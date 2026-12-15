import { rs, leerJson, escribirJson } from './rs.js'

// Perfil privado de ubicaciones (necesita token; no se publica):
// playgamic/ubicaciones.json en el almacén de cada persona.
// - ultima: el último sitio usado para buscar partidas.
// - ubicaciones: historial de sitios (los usados para buscar y los de las
//   partidas publicadas), que se proponen al buscar y al crear partidas y se
//   pueden editar o ampliar en el perfil.

const RUTA = 'playgamic/ubicaciones.json'

export function nuevoIdUbicacion() {
  return `u-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`
}

export function claveLugar(lat, lng) {
  return `${Number(lat).toFixed(5)},${Number(lng).toFixed(5)}`
}

function limpiarLugar(u) {
  if (!u || typeof u.nombre !== 'string' || !u.nombre.trim()) return null
  if (!Number.isFinite(Number(u.lat)) || !Number.isFinite(Number(u.lng))) return null
  return { nombre: u.nombre.trim(), lat: Number(u.lat), lng: Number(u.lng) }
}

export function limpiarPerfilUbicaciones(doc) {
  const lista = Array.isArray(doc?.ubicaciones) ? doc.ubicaciones : []
  const ubicaciones = lista
    .map((u) => {
      const l = limpiarLugar(u)
      return l ? { id: String(u.id || nuevoIdUbicacion()), ...l } : null
    })
    .filter(Boolean)

  // Si hay última pero no está en el historial (documentos antiguos), se añade.
  const ultima = limpiarLugar(doc?.ultima)
  if (ultima) {
    const clave = claveLugar(ultima.lat, ultima.lng)
    if (!ubicaciones.some((u) => claveLugar(u.lat, u.lng) === clave)) {
      ubicaciones.unshift({ id: nuevoIdUbicacion(), ...ultima })
    }
  }
  return { ultima, ubicaciones }
}

export async function leerPerfilUbicaciones() {
  if (!rs.almacenes.usuario?.token) return { ultima: null, ubicaciones: [] }
  try {
    const { documento } = await leerJson('usuario', RUTA)
    return limpiarPerfilUbicaciones(documento)
  } catch (e) {
    return { ultima: null, ubicaciones: [] }
  }
}

export async function guardarPerfilUbicaciones(perfil) {
  const limpio = limpiarPerfilUbicaciones(perfil)
  await escribirJson('usuario', RUTA, {
    v: 2,
    ultima: limpio.ultima,
    ubicaciones: limpio.ubicaciones,
    actualizado: new Date().toISOString(),
  })
  return limpio
}

// Solo la lista (Crear la usa para "tus sitios de siempre").
export async function leerUbicaciones() {
  const { ubicaciones } = await leerPerfilUbicaciones()
  return ubicaciones
}

export async function guardarUbicaciones(lista) {
  const actual = await leerPerfilUbicaciones()
  return guardarPerfilUbicaciones({ ultima: actual.ultima, ubicaciones: lista })
}

// Apunta un sitio usado para buscar partidas: queda como último y al principio del historial.
export async function registrarUbicacion(lugar) {
  const l = limpiarLugar(lugar)
  if (!l) return null
  const perfil = await leerPerfilUbicaciones()
  const clave = claveLugar(l.lat, l.lng)
  const ya = perfil.ubicaciones.find((u) => claveLugar(u.lat, u.lng) === clave)
  const resto = perfil.ubicaciones.filter((u) => claveLugar(u.lat, u.lng) !== clave)
  const entrada = ya ? { ...ya } : { id: nuevoIdUbicacion(), ...l }
  return guardarPerfilUbicaciones({
    ultima: { nombre: entrada.nombre || l.nombre, lat: l.lat, lng: l.lng },
    ubicaciones: [entrada, ...resto],
  })
}
