import { reactive } from 'vue'
import { rs, listar, leerJson, escribirJson, borrar } from './rs.js'

// Las partidas viven en el almacén del servidor, una por documento:
// playgamic/partidas/<id>.json. Aquí se cargan, se guardan y se normalizan.

const CARPETA = 'playgamic/partidas'

export const partidas = reactive([])
export const partidasEstado = reactive({ cargada: false, cargando: false, error: '' })

export function normalizar(p) {
  return {
    ...p,
    id: String(p.id || ''),
    titulo: String(p.titulo || 'Partida'),
    fecha: String(p.fecha || ''),
    hora: String(p.hora || ''),
    lugar: String(p.lugar || ''),
    lat: Number(p.lat) || 0,
    lng: Number(p.lng) || 0,
    juegos: Array.isArray(p.juegos)
      ? p.juegos.filter((j) => j && Number.isFinite(Number(j.id))).map((j) => ({ id: Number(j.id), nombre: String(j.nombre || `Juego ${j.id}`) }))
      : [],
    categorias: Array.isArray(p.categorias) ? p.categorias.map(String) : [],
    minimo: Number(p.minimo) || 1,
    maximo: Number(p.maximo) || 1,
    apuntados: (Array.isArray(p.apuntados) ? p.apuntados : [])
      .map((x) => {
        if (typeof x === 'string') return { nombre: x, avatar: '' }
        if (!x || typeof x !== 'object') return null
        const nombre = String(x.nombre || '')
        const avatar = typeof x.avatar === 'string' && x.avatar.startsWith('data:image/') && x.avatar.length <= 60000
          ? x.avatar
          : ''
        return { nombre, avatar }
      })
      .filter((x) => x && x.nombre),
    anfitrion: String(p.anfitrion || ''),
    direccionAnfitrion: String(p.direccionAnfitrion || ''),
    notas: String(p.notas || ''),
    creada: String(p.creada || ''),
  }
}

export function nuevoId() {
  return `p-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`
}

export async function cargarPartidas() {
  if (!rs.almacenes.servidor?.token) {
    partidasEstado.cargada = true
    return
  }
  partidasEstado.cargando = true
  partidasEstado.error = ''
  try {
    const items = await listar('servidor', CARPETA)
    const docs = []
    for (const nombre of Object.keys(items)) {
      if (!nombre.endsWith('.json')) continue
      try {
        const { documento } = await leerJson('servidor', `${CARPETA}/${nombre}`)
        if (documento && typeof documento === 'object' && documento.id) docs.push(normalizar(documento))
      } catch (e) { /* un documento roto no tumba la lista */ }
    }
    partidas.splice(0, partidas.length, ...docs)
  } catch (e) {
    partidasEstado.error = `No se han podido leer las partidas del almacén del servidor: ${e.message || 'error desconocido'}.`
  } finally {
    partidasEstado.cargando = false
    partidasEstado.cargada = true
  }
}

export async function guardarPartida(p) {
  const doc = normalizar(p)
  if (!doc.id) throw new Error('La partida no tiene identificador.')
  await escribirJson('servidor', `${CARPETA}/${doc.id}.json`, doc)
  const i = partidas.findIndex((x) => x.id === doc.id)
  if (i >= 0) partidas.splice(i, 1, doc)
  else partidas.push(doc)
  return doc
}

export async function borrarPartida(id) {
  await borrar('servidor', `${CARPETA}/${id}.json`)
  const i = partidas.findIndex((x) => x.id === id)
  if (i >= 0) partidas.splice(i, 1)
}
