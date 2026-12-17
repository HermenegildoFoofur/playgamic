import { reactive } from 'vue'
import { rs, leerJson, escribirJson } from './rs.js'

// Lista de personas a las que sigo (mis contactos / amigos). Vive en mi parte
// privada: playgamic/siguiendo.json. Es simplemente una lista mía; no hace falta
// que la otra persona acepte nada.
const RUTA = 'playgamic/siguiendo.json'

export const siguiendo = reactive([])

export function normalizar(direccion) {
  return String(direccion || '').trim().toLowerCase()
}

export function sigo(direccion) {
  const d = normalizar(direccion)
  return siguiendo.some((x) => x.direccion === d)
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
  } catch (e) { /* sin lista todavía */ }
}

export async function alternarSeguir(direccion, alias = '') {
  const d = normalizar(direccion)
  if (!d) return false
  const i = siguiendo.findIndex((x) => x.direccion === d)
  if (i >= 0) siguiendo.splice(i, 1)
  else siguiendo.push({ direccion: d, alias: String(alias || ''), desde: new Date().toISOString() })
  await escribirJson('usuario', RUTA, { v: 1, siguiendo: [...siguiendo], actualizado: new Date().toISOString() })
  return sigo(d)
}
