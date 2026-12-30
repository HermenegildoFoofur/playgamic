import { reactive } from 'vue'
import { rs, listar, leerJson, escribirJson, borrar, SERVIDOR_POR_DEFECTO } from './rs.js'
import { leerPublicoJson, listarPublico } from './publico.js'
import { t } from './i18n.js'
import { notificarCambioParticipacion, notificarPartidaNueva } from './eventos.js'

// Modelo sin duplicar:
// - La partida vive en la parte pública del almacén de quien la organiza:
//   public/playgamic/partidas/<id>.json
// - El indexador (almacén del servidor) solo guarda referencias a partidas
//   (playgamic/indice/<id>.json) y la lista de usuarios indexados
//   (playgamic/usuarios/<usuario>.json).
// - Los apuntes son documentos aparte en el indexador
//   (playgamic/apuntes/<idPartida>/<usuario>.json): nadie escribe en el
//   almacén de otro.

const CARPETA = 'public/playgamic/partidas'
// El índice y los apuntes viven en la parte pública del indexador: así una
// partida compartida se puede abrir sin cuenta (lectura anónima).
const INDICE = 'public/playgamic/indice'
const USUARIOS = 'playgamic/usuarios'
const APUNTES = 'public/playgamic/apuntes'
// Rutas antiguas (índice y apuntes privados): se siguen leyendo si existen.
const INDICE_VIEJO = 'playgamic/indice'
const APUNTES_VIEJO = 'playgamic/apuntes'

const almacenIndice = () => String(rs.almacenes.servidor?.direccion || SERVIDOR_POR_DEFECTO).toLowerCase()

export const partidas = reactive([])
export const partidasEstado = reactive({ cargada: false, cargando: false, error: '' })

// Nombre de documento seguro a partir de una dirección (adela@host → adela_host).
export function claveUsuario(direccion) {
  return String(direccion || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
}

export function normalizar(p) {
  return {
    ...p,
    id: String(p.id || ''),
    titulo: String(p.titulo || t('Partida')),
    fecha: String(p.fecha || ''),
    hora: String(p.hora || ''),
    lugar: String(p.lugar || ''),
    lat: Number(p.lat) || 0,
    lng: Number(p.lng) || 0,
    juegos: Array.isArray(p.juegos)
      ? p.juegos.filter((j) => j && Number.isFinite(Number(j.id))).map((j) => ({ id: Number(j.id), nombre: String(j.nombre || t('partidasJuegoId', { id: j.id })) }))
      : [],
    categorias: Array.isArray(p.categorias) ? p.categorias.map(String) : [],
    minimo: Number(p.minimo) || 1,
    maximo: Number(p.maximo) || 1,
    autor: String(p.autor || '').toLowerCase(),
    notas: String(p.notas || ''),
    creada: String(p.creada || ''),
  }
}

export function nuevoId() {
  return `p-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`
}

// Da de alta a la persona en el índice de usuarios del indexador.
export async function registrarUsuario(direccion) {
  const d = String(direccion || '').toLowerCase()
  if (!rs.almacenes.servidor?.token || !d) return false
  try {
    await escribirJson('servidor', `${USUARIOS}/${claveUsuario(d)}.json`, {
      v: 1,
      direccion: d,
      alta: new Date().toISOString(),
    })
    return true
  } catch (e) {
    return false
  }
}

export async function cargarPartidas() {
  if (!rs.almacenes.servidor?.token) {
    partidasEstado.cargada = true
    return
  }
  partidasEstado.cargando = true
  partidasEstado.error = ''
  try {
    const refsPorId = new Map()
    for (const carpeta of [INDICE, INDICE_VIEJO]) {
      let items = {}
      try { items = await listar('servidor', carpeta) } catch (e) { continue }
      for (const nombre of Object.keys(items)) {
        if (!nombre.endsWith('.json')) continue
        try {
          const { documento } = await leerJson('servidor', `${carpeta}/${nombre}`)
          if (documento && documento.autor && documento.id && !refsPorId.has(documento.id)) {
            refsPorId.set(documento.id, documento)
          }
        } catch (e) { /* referencia rota: se ignora */ }
      }
    }
    const refs = [...refsPorId.values()]
    const docs = []
    for (const ref of refs) {
      const ruta = ref.ruta || `${CARPETA}/${ref.id}.json`
      // Lectura pública, sin token, del almacén de quien organiza.
      const doc = await leerPublicoJson(ref.autor, ruta)
      if (doc && typeof doc === 'object' && doc.id) {
        docs.push({ ...normalizar(doc), autor: String(doc.autor || ref.autor).toLowerCase() })
      }
    }
    partidas.splice(0, partidas.length, ...docs)
  } catch (e) {
    partidasEstado.error = t('partidasErrorCargarIndice', { motivo: e.message || t('error desconocido') })
  } finally {
    partidasEstado.cargando = false
    partidasEstado.cargada = true
  }
}

// Partidas públicas organizadas por un jugador (se puede leer sin cuenta).
export async function cargarPartidasDeJugador(direccion) {
  const d = String(direccion || '').trim().toLowerCase()
  if (!d) return []
  const conToken = Boolean(rs.almacenes.servidor?.token)
  const refs = new Map()
  for (const carpeta of [INDICE, INDICE_VIEJO]) {
    let items = {}
    try {
      items = conToken ? await listar('servidor', carpeta) : await listarPublico(almacenIndice(), carpeta)
    } catch (e) { continue }
    for (const nombre of Object.keys(items || {})) {
      if (!nombre.endsWith('.json')) continue
      try {
        let doc = null
        if (conToken) {
          const r = await leerJson('servidor', `${carpeta}/${nombre}`)
          doc = r?.documento
        } else {
          doc = await leerPublicoJson(almacenIndice(), `${carpeta}/${nombre}`)
        }
        if (doc && doc.id && String(doc.autor || '').toLowerCase() === d && !refs.has(doc.id)) {
          refs.set(doc.id, doc)
        }
      } catch (e) { /* referencia ilegible */ }
    }
  }
  const docs = []
  await Promise.all([...refs.values()].map(async (ref) => {
    let doc = null
    try {
      doc = await leerPublicoJson(d, ref.ruta || `${CARPETA}/${ref.id}.json`)
    } catch (e) { doc = null }
    if (!doc || !doc.id) {
      const enMemoria = partidas.find((x) => x.id === ref.id)
      if (enMemoria && String(enMemoria.autor || '').toLowerCase() === d) doc = enMemoria
    }
    if (doc && doc.id) docs.push({ ...normalizar(doc), autor: String(doc.autor || d).toLowerCase() })
  }))
  return docs
}

function nombresJuegos(p) {
  return (p?.juegos || []).map((j) => `${Number(j?.id) || 0}:${String(j?.nombre || '')}`).join('|')
}

export function camposCambiadosPartida(antes, despues) {
  if (!antes || !despues) return []
  const campos = []
  if (String(antes.titulo || '') !== String(despues.titulo || '')) campos.push('titulo')
  if (String(antes.fecha || '') !== String(despues.fecha || '')) campos.push('fecha')
  if (String(antes.hora || '') !== String(despues.hora || '')) campos.push('hora')
  if (String(antes.lugar || '') !== String(despues.lugar || '')) campos.push('lugar')
  if (Number(antes.maximo || 0) !== Number(despues.maximo || 0) || Number(antes.minimo || 0) !== Number(despues.minimo || 0)) campos.push('plazas')
  if (nombresJuegos(antes) !== nombresJuegos(despues)) campos.push('juegos')
  if (String(antes.notas || '') !== String(despues.notas || '')) campos.push('notas')
  if (JSON.stringify(antes.categorias || []) !== JSON.stringify(despues.categorias || [])) campos.push('categorias')
  if (String(antes.fondo || '') !== String(despues.fondo || '') || String(antes.fondoDibujo || '') !== String(despues.fondoDibujo || '')) campos.push('fondo')
  return campos
}

export async function avisarSistemaChatPartida(partidaId, evento, sujeto = '', extra = {}) {
  if (!partidaId) return
  try {
    const mod = await import('./chats.js')
    await mod.enviarMensajeSistemaChat(partidaId, evento, sujeto, extra)
  } catch (e) { /* sin mensaje de sistema */ }
}

export async function notificarExpulsionPartida(partida, objetivo) {
  if (!partida || !partida.id || !objetivo) return
  const autor = String(partida.autor || partida.anfitrion || '').toLowerCase()
  try {
    await notificarCambioParticipacion({
      tipo: 'expulsion', destinos: [objetivo], actor: autor, partidaId: partida.id,
      titulo: partida.titulo || t('Partida'), privada: Boolean(partida.privada), anfitrion: partida.anfitrion || autor,
      fecha: partida.fecha || '', hora: partida.hora || '', lugar: partida.lugar || '',
    })
  } catch (e) { /* sin evento */ }
}

export async function guardarPartida(p, opciones = {}) {
  const doc = normalizar(p)
  if (!doc.id) throw new Error(t('La partida no tiene identificador.'))
  const direccion = String(rs.almacenes.usuario?.direccion || '').toLowerCase()
  if (!direccion) throw new Error(t('No hay almacén de usuario conectado.'))
  doc.autor = direccion
  const anterior = partidas.find((x) => x.id === doc.id) || null
  // 1. La partida, en la parte pública de mi almacén.
  await escribirJson('usuario', `${CARPETA}/${doc.id}.json`, doc)
  // 2. La referencia, en el indexador.
  await escribirJson('servidor', `${INDICE}/${doc.id}.json`, {
    v: 1,
    id: doc.id,
    autor: doc.autor,
    ruta: `${CARPETA}/${doc.id}.json`,
    creada: doc.creada,
  })
  // 3. Que el índice de usuarios me conozca.
  await registrarUsuario(doc.autor)
  const i = partidas.findIndex((x) => x.id === doc.id)
  if (i >= 0) partidas.splice(i, 1, doc)
  else partidas.push(doc)
  if (opciones.nueva) notificarPartidaNueva(doc).catch(() => {})
  try {
    if (opciones.nueva) {
      await avisarSistemaChatPartida(doc.id, 'creada', doc.autor)
    } else if (anterior) {
      const campos = camposCambiadosPartida(anterior, doc)
      if (campos.length) await avisarSistemaChatPartida(doc.id, 'edicion', doc.autor, { campos })
    }
  } catch (e) { /* sin mensaje de sistema */ }
  try { window.dispatchEvent(new CustomEvent('playgamic:datos')) } catch (e) { /* sin ventana */ }
  return doc
}

export async function borrarPartida(id) {
  const direccion = rs.almacenes.usuario?.direccion
  try { await borrar('usuario', `${CARPETA}/${id}.json`) } catch (e) { /* puede no existir */ }
  try { await borrar('servidor', `${INDICE}/${id}.json`) } catch (e) { /* puede no existir */ }
  try { await borrar('servidor', `${INDICE_VIEJO}/${id}.json`) } catch (e) { /* ruta antigua */ }
  const i = partidas.findIndex((x) => x.id === id)
  if (i >= 0) partidas.splice(i, 1)
  try { window.dispatchEvent(new CustomEvent('playgamic:datos')) } catch (e) { /* sin ventana */ }
  return direccion || ''
}

// Personas en una partida: quien organiza y quienes se han apuntado (sin repetir).
export function participantesDe(p, apuntes = []) {
  const autor = String((p && p.autor) || '').toLowerCase()
  const fuera = new Set(((p && p.fueraPartida) || []).map((x) => String(x).toLowerCase()))
  const lista = []
  const vistos = new Set()
  for (const d of [autor, ...(apuntes || []).map((a) => a.autor)]) {
    const k = String(d || '').toLowerCase()
    if (!k || vistos.has(k)) continue
    if (fuera.has(k) && k !== autor) continue
    vistos.add(k)
    lista.push(k)
  }
  return lista
}

export function estaExpulsado(p, direccion) {
  const d = String(direccion || '').toLowerCase()
  return Boolean(p && Array.isArray(p.fueraPartida) && p.fueraPartida.some((x) => String(x).toLowerCase() === d))
}

// ---- Lectura pública (sin cuenta): resolver una partida por su id ----

// Lee una partida sin token: busca su referencia en el índice público del
// indexador y luego la partida en la parte pública del almacén de quien organiza.
export async function leerPartidaPublica(id) {
  const limpio = String(id || '').trim()
  if (!limpio) return null
  const ref = await leerPublicoJson(almacenIndice(), `${INDICE}/${limpio}.json`)
  if (!ref || !ref.autor) return null
  const doc = await leerPublicoJson(ref.autor, ref.ruta || `${CARPETA}/${limpio}.json`)
  if (!doc || typeof doc !== 'object' || !doc.id) return null
  return { ...normalizar(doc), autor: String(doc.autor || ref.autor).toLowerCase() }
}

export async function cargarApuntesPublicos(partidaId) {
  const items = await listarPublico(almacenIndice(), `${APUNTES}/${partidaId}`)
  const lista = []
  for (const nombre of Object.keys(items)) {
    if (!nombre.endsWith('.json')) continue
    const documento = await leerPublicoJson(almacenIndice(), `${APUNTES}/${partidaId}/${nombre}`)
    if (documento && documento.autor) {
      lista.push({ autor: String(documento.autor).toLowerCase(), creado: String(documento.creado || '') })
    }
  }
  return lista
}

// ---- Apuntes (documentos en el indexador, uno por persona y partida) ----

export async function cargarApuntes(partidaId) {
  if (!rs.almacenes.servidor?.token) return cargarApuntesPublicos(partidaId)
  const porAutor = new Map()
  for (const carpeta of [APUNTES, APUNTES_VIEJO]) {
    let items = {}
    try { items = await listar('servidor', `${carpeta}/${partidaId}`) } catch (e) { continue }
    for (const nombre of Object.keys(items)) {
      if (!nombre.endsWith('.json')) continue
      try {
        const { documento } = await leerJson('servidor', `${carpeta}/${partidaId}/${nombre}`)
        if (documento && documento.autor) {
          const autor = String(documento.autor).toLowerCase()
          if (!porAutor.has(autor)) porAutor.set(autor, { autor, creado: String(documento.creado || '') })
        }
      } catch (e) { /* apunte ilegible */ }
    }
  }
  return [...porAutor.values()]
}

export async function apuntarse(partidaId, direccion, contexto = {}) {
  const d = String(direccion || '').toLowerCase()
  let antes = []
  try { antes = await cargarApuntes(partidaId) } catch (e) { antes = [] }
  const yaEstaba = antes.some((a) => String(a.autor || '').toLowerCase() === d)
  await escribirJson('servidor', `${APUNTES}/${partidaId}/${claveUsuario(d)}.json`, {
    v: 1,
    partida: partidaId,
    autor: d,
    creado: new Date().toISOString(),
  })
  if (!yaEstaba) {
    await avisarSistemaChatPartida(partidaId, 'entrada', d)
    const p = contexto.partida || {}
    const anfitrion = String(contexto.anfitrion || p.anfitrion || p.autor || '').toLowerCase()
    const autor = String(p.autor || anfitrion).toLowerCase()
    const destinos = new Set([...antes.map((a) => String(a.autor || '').toLowerCase()), anfitrion, autor].filter(Boolean))
    destinos.delete(d)
    notificarCambioParticipacion({
      tipo: 'apunte', destinos: [...destinos], actor: d, partidaId,
      titulo: contexto.titulo || p.titulo || t('Partida'),
      privada: Boolean(contexto.privada ?? p.privada), anfitrion,
      fecha: contexto.fecha || p.fecha || '', hora: contexto.hora || p.hora || '', lugar: contexto.lugar || p.lugar || '',
    }).catch(() => {})
  }
}

export async function desapuntarse(partidaId, direccion, contexto = {}) {
  const d = String(direccion || '').toLowerCase()
  let antes = []
  try { antes = await cargarApuntes(partidaId) } catch (e) { antes = [] }
  const estaba = antes.some((a) => String(a.autor || '').toLowerCase() === d)
  try { await borrar('servidor', `${APUNTES}/${partidaId}/${claveUsuario(d)}.json`) } catch (e) { /* nada */ }
  try { await borrar('servidor', `${APUNTES_VIEJO}/${partidaId}/${claveUsuario(d)}.json`) } catch (e) { /* ruta antigua */ }
  if (estaba) {
    await avisarSistemaChatPartida(partidaId, 'salida', d)
    const p = contexto.partida || {}
    const anfitrion = String(contexto.anfitrion || p.anfitrion || p.autor || '').toLowerCase()
    const autor = String(p.autor || anfitrion).toLowerCase()
    const destinos = new Set([...antes.map((a) => String(a.autor || '').toLowerCase()), anfitrion, autor].filter(Boolean))
    destinos.delete(d)
    notificarCambioParticipacion({
      tipo: 'desapunte', destinos: [...destinos], actor: d, partidaId,
      titulo: contexto.titulo || p.titulo || t('Partida'),
      privada: Boolean(contexto.privada ?? p.privada), anfitrion,
      fecha: contexto.fecha || p.fecha || '', hora: contexto.hora || p.hora || '', lugar: contexto.lugar || p.lugar || '',
    }).catch(() => {})
  }
}

// Copia a la parte pública del indexador las referencias y apuntes antiguos
// (de antes de que el índice pasara a public/). Así los enlaces compartidos de
// partidas antiguas también se abren sin cuenta. Solo toca las partidas de quien
// tiene la sesión abierta.
export async function migrarIndicePropio() {
  const mi = String(rs.almacenes.usuario?.direccion || '').toLowerCase()
  if (!mi || !rs.almacenes.servidor?.token) return
  let items = {}
  try { items = await listar('servidor', INDICE_VIEJO) } catch (e) { return }
  for (const nombre of Object.keys(items)) {
    if (!nombre.endsWith('.json')) continue
    try {
      const { documento } = await leerJson('servidor', `${INDICE_VIEJO}/${nombre}`)
      if (!documento || !documento.id || String(documento.autor || '').toLowerCase() !== mi) continue
      let publica = null
      try { publica = (await leerJson('servidor', `${INDICE}/${documento.id}.json`)).documento } catch (e) { /* no existe */ }
      if (!publica) {
        await escribirJson('servidor', `${INDICE}/${documento.id}.json`, {
          v: 1, id: documento.id, autor: mi,
          ruta: documento.ruta || `${CARPETA}/${documento.id}.json`, creada: documento.creada || '',
        })
      }
      try {
        const ap = await listar('servidor', `${APUNTES_VIEJO}/${documento.id}`)
        for (const n of Object.keys(ap)) {
          if (!n.endsWith('.json')) continue
          try {
            const { documento: a } = await leerJson('servidor', `${APUNTES_VIEJO}/${documento.id}/${n}`)
            if (!a || !a.autor) continue
            let ya = null
            try { ya = (await leerJson('servidor', `${APUNTES}/${documento.id}/${n}`)).documento } catch (e) { /* no existe */ }
            if (!ya) {
              await escribirJson('servidor', `${APUNTES}/${documento.id}/${n}`, {
                v: 1, partida: documento.id, autor: a.autor, creado: a.creado || '',
              })
            }
          } catch (e) { /* apunte ilegible */ }
        }
      } catch (e) { /* sin apuntes antiguos */ }
    } catch (e) { /* referencia ilegible */ }
  }
}
