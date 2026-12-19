import { reactive } from 'vue'
import { rs, leerTexto, escribirJson, listar } from './rs.js'
import { t } from './i18n.js'

// BoardGameGeek (XML API2) llamado directamente desde el navegador.
// La credencial vive en el almacén del servidor (playgamic/bgg.json), no en el
// repo: cualquiera con permiso sobre ese almacén la lee, es el precio de no
// tener servidor propio. Si se filtra, se regenera en BGG y se cambia aquí.

const BASE = 'https://boardgamegeek.com/xmlapi2/'

export const bgg = reactive({
  cargado: false,
  token: '',
  ruta: '',
  error: '',
  probando: false,
  prueba: '',
})

export function tokenConfigurado() {
  return Boolean(bgg.token)
}

// Saca el token venga como venga: {"token": "..."}, {"access_token": "..."},
// "Bearer ..." o un texto pelado con el token.
function extraerToken(texto) {
  const t = String(texto ?? '').trim()
  if (!t) return ''
  let valor = t
  if (t.startsWith('{') || t.startsWith('"')) {
    try { valor = JSON.parse(t) } catch (e) { valor = t }
  }
  if (typeof valor === 'string') {
    const s = valor.trim().replace(/^Bearer\s+/i, '')
    return /^[A-Za-z0-9._~+/=-]{12,}$/.test(s) ? s : ''
  }
  if (valor && typeof valor === 'object') {
    for (const k of ['token', 'access_token', 'bgg_token', 'bggToken', 'api_key', 'apikey', 'api_token', 'key']) {
      const v = valor[k]
      if (typeof v === 'string' && v.trim()) return v.trim().replace(/^Bearer\s+/i, '')
    }
    if (valor.bgg) return extraerToken(JSON.stringify(valor.bgg))
  }
  return ''
}

const RUTA_BGG = 'playgamic/bgg.json'

async function buscarTokenEnAlmacen() {
  // 1. La ruta que escribe la app.
  try {
    const t = await leerTexto('servidor', RUTA_BGG)
    const token = extraerToken(t)
    if (token) return { token, ruta: RUTA_BGG }
  } catch (e) { /* seguimos buscando */ }

  // 2. Cualquier documento de playgamic/ que parezca la credencial (por si se
  //    subió desde el panel de RemoteMongo con otro nombre).
  const mirar = (items) => Object.keys(items || {}).filter((n) => /bgg|token|credencial|api/i.test(n))
  try {
    const items = await listar('servidor', 'playgamic')
    for (const nombre of mirar(items)) {
      try {
        const t = await leerTexto('servidor', `playgamic/${nombre}`)
        const token = extraerToken(t)
        if (token) return { token, ruta: `playgamic/${nombre}` }
      } catch (e) { /* siguiente */ }
    }
  } catch (e) { /* carpeta ilegible o vacía */ }
  return { token: '', ruta: '' }
}

export async function cargarCredencial() {
  if (!rs.almacenes.servidor?.token) {
    bgg.cargado = true
    bgg.token = ''
    bgg.ruta = ''
    return
  }
  try {
    const { token, ruta } = await buscarTokenEnAlmacen()
    bgg.token = token
    bgg.ruta = ruta
    bgg.error = token
      ? ''
      : t('bggSinToken')
  } catch (e) {
    bgg.error = t('bggErrorLeerCredencial', { motivo: e.message || t('error desconocido') })
  } finally {
    bgg.cargado = true
  }
}


// BGG pide no más de una petición por segundo: se encadenan las llamadas.
let turno = Promise.resolve()
let ultima = 0
function esperarTurno() {
  const siguiente = turno.then(async () => {
    const espera = Math.max(0, ultima + 1100 - Date.now())
    if (espera) await new Promise((r) => setTimeout(r, espera))
    ultima = Date.now()
  })
  turno = siguiente.catch(() => {})
  return siguiente
}

async function peticion(recurso, params = {}, { ttl = 86400000 } = {}) {
  if (!bgg.token) throw new Error(t('bggSinTokenPeticion'))
  await esperarTurno()
  const url = new URL(BASE + recurso)
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, String(v))
  // BGG pide minimizar llamadas: cada respuesta se guarda en el navegador.
  const clave = `playgamic:bgg:${url}`
  if (ttl > 0) {
    try {
      const g = JSON.parse(localStorage.getItem(clave) || 'null')
      if (g && Date.now() - g.t < ttl && typeof g.texto === 'string') {
        const xml = new DOMParser().parseFromString(g.texto, 'application/xml')
        if (!xml.querySelector('parsererror')) return { xml, cacheada: true }
      }
    } catch (e) { /* caché ilegible, se pide a BGG */ }
  }
  let res
  try {
    res = await fetch(url, { headers: { Authorization: `Bearer ${bgg.token}` } })
  } catch (e) {
    throw new Error(t('No se ha podido contactar con BoardGameGeek (red o bloqueo del navegador).'))
  }
  if (res.status === 202) return { esperando: true, estado: 202 }
  if (res.status === 401) {
    throw new Error(t('BGG rechaza el token (401). Revisa que la aplicación esté aprobada y el token sea el bueno.'))
  }
  if (res.status === 429) throw new Error(t('BGG pide esperar un poco (429). Prueba en unos segundos.'))
  if (res.status === 403) throw new Error(t('BGG no deja hacer esa consulta (403).'))
  if (!res.ok) throw new Error(t('bggHaRespondido', { estado: res.status }))
  const texto = await res.text()
  const xml = new DOMParser().parseFromString(texto, 'application/xml')
  if (xml.querySelector('parsererror')) throw new Error(t('BGG ha devuelto algo que no se entiende.'))
  if (ttl > 0) {
    try { localStorage.setItem(clave, JSON.stringify({ t: Date.now(), texto })) } catch (e) { /* sin sitio */ }
  }
  return { xml }
}

export async function probarToken() {
  bgg.probando = true
  bgg.prueba = ''
  try {
    const r = await peticion('thing', { id: 13 })
    const nombre = r.xml?.querySelector('item > name[type="primary"]')?.getAttribute('value') || ''
    bgg.prueba = t('bggCredencialFunciona', { nombre: nombre || 'ok' })
    return true
  } catch (e) {
    bgg.prueba = e.message || t('La credencial no funciona.')
    return false
  } finally {
    bgg.probando = false
  }
}

export async function buscar(texto) {
  const q = String(texto || '').trim()
  if (q.length < 2) throw new Error(t('Escribe al menos dos letras para buscar.'))
  const r = await peticion('search', { query: q, type: 'boardgame' })
  if (r.esperando) throw new Error(t('BGG está ocupado; prueba otra vez.'))
  const candidatos = [...r.xml.querySelectorAll('item')].map((item) => ({
    id: Number(item.getAttribute('id')),
    nombre: item.querySelector('name')?.getAttribute('value') || t('bggJuegoId', { id: item.getAttribute('id') }),
    anio: item.querySelector('yearpublished')?.getAttribute('value') || '',
  })).filter((j) => Number.isFinite(j.id)).slice(0, 40)
  if (!candidatos.length) return []
  // La búsqueda de BGG mezcla expansiones y accesorios aunque se pida type=boardgame.
  // Se consulta thing (en lotes de 20) y solo se dejan los que BGG marca como juego base.
  const tipos = new Map()
  for (let i = 0; i < candidatos.length; i += 20) {
    const lote = candidatos.slice(i, i + 20).map((j) => j.id)
    try {
      const detalle = await peticion('thing', { id: lote.join(','), stats: 0 })
      if (detalle.esperando) continue
      for (const item of detalle.xml.querySelectorAll('item')) {
        tipos.set(Number(item.getAttribute('id')), String(item.getAttribute('type') || '').toLowerCase())
      }
    } catch (e) { /* si falla el filtro, se conservan los resultados de búsqueda */ }
  }
  return candidatos
    .filter((j) => {
      const tipo = tipos.get(j.id)
      return !tipo || tipo === 'boardgame'
    })
    .slice(0, 15)
}

// Ficha de uno o varios juegos: nombre principal, año, categorías y jugadores.
export async function ficha(ids) {
  const lista = (Array.isArray(ids) ? ids : [ids]).map(Number).filter((n) => n > 0)
  if (!lista.length) return []
  const r = await peticion('thing', { id: lista.join(','), stats: 0 })
  if (r.esperando) throw new Error(t('BGG está ocupado; prueba otra vez.'))
  return [...r.xml.querySelectorAll('item')].map((item) => ({
    id: Number(item.getAttribute('id')),
    nombre: item.querySelector('name[type="primary"]')?.getAttribute('value') || '',
    anio: item.querySelector('yearpublished')?.getAttribute('value') || '',
    categorias: [...item.querySelectorAll('link[type="boardgamecategory"]')].map((l) => l.getAttribute('value')),
    minJugadores: Number(item.querySelector('minplayers')?.getAttribute('value') || 0) || null,
    maxJugadores: Number(item.querySelector('maxplayers')?.getAttribute('value') || 0) || null,
  }))
}

// Colección pública de una persona. BGG prepara el XML en segundo plano: la
// primera respuesta suele ser 202 y hay que reintentar.
export async function coleccion(usuario, { intentos = 8, espera = 2500 } = {}) {
  const u = String(usuario || '').trim().replace(/^@+/, '')
  if (!u) throw new Error(t('Escribe tu usuario de BoardGameGeek.'))
  if (u.includes('@')) {
    throw new Error(t('bggCorreoNoUsuario'))
  }
  for (let i = 0; i < intentos; i++) {
    const r = await peticion('collection', { username: u, own: 1 }, { ttl: 3600000 })
    if (r.esperando) {
      await new Promise((ok) => setTimeout(ok, espera))
      continue
    }
    const raiz = r.xml.documentElement
    const error = r.xml.querySelector('error message, errors message')?.textContent?.trim() || ''
    if (error || raiz?.tagName === 'errors') {
      throw new Error(t('bggColeccionNoLegible', { usuario: u, detalle: error ? `: ${error}` : '' }))
    }
    const items = [...r.xml.querySelectorAll('item')]
    const total = Number(raiz?.getAttribute('total') || 0)
    if (!items.length && total > 0) {
      throw new Error(t('BGG sigue preparando la colección; prueba otra vez en unos segundos.'))
    }
    return items.map((item) => ({
      id: Number(item.getAttribute('objectid')),
      nombre: item.querySelector('name')?.textContent?.trim() || `Juego ${item.getAttribute('objectid')}`,
    })).filter((j) => Number.isFinite(j.id) && j.id > 0)
  }
  throw new Error(t('BGG sigue preparando la colección; prueba otra vez en unos segundos.'))
}
