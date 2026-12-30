import { rs, leerJson, escribirJson, borrar, listar } from './rs.js'
import { leerPublicoJson, listarPublico } from './publico.js'
import {
  asegurarIdentidad, cifrarParaConFirma, descifrarSobre, cifrarBloque, descifrarBloque,
  b64url, deB64url, huella, firmar, verificar,
} from './claves.js'
import { claveUsuario } from './partidas.js'
import { SERVIDOR_POR_DEFECTO } from './rs.js'
import { t } from './i18n.js'

// Chat de una partida. El registro de mensajes vive en la parte pública del
// indexador: public/playgamic/chats/<idPartida>/mensajes/<epoca>/<msg>.json
// (texto cifrado AES-GCM + firma del autor).
//
// Claves por épocas:
// - Época 0 (base): derivada del id de la partida; todos los que ven la partida
//   la pueden derivar. Es el historial "inicial".
// - Al echar a alguien del chat, el anfitrión crea una época nueva con clave
//   aleatoria y reparte un sobre con TODAS las claves a cada miembro que se
//   queda (en su almacén: public/playgamic/chats/<id>/llaves/<epoca>/).
//   El expulsado conserva las claves que ya tenía (lee lo anterior) pero no
//   recibe la nueva (no lee lo siguiente). Los demás la recogen solos.
// - Si un miembro entra cuando ya hay épocas, pide las claves (solicitud) y
//   cualquier miembro que las tenga le deja una bienvenida cifrada.

const RAIZ = 'public/playgamic/chats'
const MIS_CLAVES = 'playgamic/chats'
const MIS_CHATS = 'playgamic/chats/mios.json'

const almacenIndice = () => String(rs.almacenes.servidor?.direccion || SERVIDOR_POR_DEFECTO).toLowerCase()
const miDireccion = () => String(rs.almacenes.usuario?.direccion || '').toLowerCase()
const aadMensaje = (id, epoca, autor) => `playgamic:chat:${id}:${epoca}:${autor}`

export async function claveBase(id) {
  return deB64url(await huella(`playgamic:chat:${id}`))
}

async function leerClavesGuardadas(id) {
  try {
    const { documento } = await leerJson('usuario', `${MIS_CLAVES}/${id}.json`)
    const claves = documento && documento.claves && typeof documento.claves === 'object' ? documento.claves : {}
    const limpias = {}
    for (const [e, v] of Object.entries(claves)) {
      if (/^\d+$/.test(e) && typeof v === 'string' && v) limpias[Number(e)] = v
    }
    return limpias
  } catch (e) {
    return {}
  }
}

async function guardarClavesGuardadas(id, claves) {
  // Solo se guardan las épocas aleatorias (>=1); la base se deriva.
  const out = {}
  for (const [e, v] of Object.entries(claves)) {
    if (Number(e) >= 1) out[Number(e)] = typeof v === 'string' ? v : b64url(v)
  }
  await escribirJson('usuario', `${MIS_CLAVES}/${id}.json`, { v: 1, sala: id, claves: out, actualizado: new Date().toISOString() })
}

// Devuelve { 0: bytes, 1: bytes, ... } con todas las claves que tengo.
export async function misClavesChat(id) {
  const mapa = { 0: await claveBase(id) }
  const guardadas = await leerClavesGuardadas(id)
  for (const [e, v] of Object.entries(guardadas)) mapa[Number(e)] = deB64url(v)
  return mapa
}

export async function maximaEpocaMia(id) {
  const claves = await misClavesChat(id)
  return Math.max(...Object.keys(claves).map(Number))
}

// ---- Mensajes ----

export async function enviarMensajeChat(partidaId, texto, epoca, claveBytes) {
  const id = await asegurarIdentidad()
  const autor = id.direccion
  const limpio = String(texto || '').trim()
  if (!limpio) throw new Error(t('Escribe un mensaje.'))
  const contenido = { v: 1, sala: partidaId, epoca, autor, texto: limpio.slice(0, 2000), enviado: new Date().toISOString() }
  const bloque = await cifrarBloque(claveBytes, new TextEncoder().encode(JSON.stringify(contenido)), aadMensaje(partidaId, epoca, autor))
  const firma = await firmar(`${partidaId}|${epoca}|${autor}|${contenido.enviado}|${bloque.iv}|${bloque.datos}`)
  const archivo = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}.json`
  await escribirJson('servidor', `${RAIZ}/${partidaId}/mensajes/${epoca}/${archivo}`, {
    v: 1, tipo: 'mensaje-chat', sala: partidaId, epoca, autor, enviado: contenido.enviado,
    iv: bloque.iv, datos: bloque.datos, firma,
  })
  return { ...contenido, id: archivo }
}

// Mensaje de sistema cifrado con la clave base (época 0), visible para quien
// tiene acceso al chat aunque haya rotado claves.
export async function enviarMensajeSistemaChat(partidaId, evento, sujeto = '', extra = {}) {
  const id = await asegurarIdentidad()
  const autor = id.direccion
  const epoca = 0
  const clave = await claveBase(partidaId)
  const contenido = {
    v: 1, sala: partidaId, epoca, autor, texto: '', enviado: new Date().toISOString(),
    sistema: {
      evento: String(evento || ''),
      sujeto: String(sujeto || '').toLowerCase(),
      ...(extra && typeof extra === 'object' ? extra : {}),
    },
  }
  const bloque = await cifrarBloque(clave, new TextEncoder().encode(JSON.stringify(contenido)), aadMensaje(partidaId, epoca, autor))
  const firma = await firmar(`${partidaId}|${epoca}|${autor}|${contenido.enviado}|${bloque.iv}|${bloque.datos}`)
  const archivo = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}.json`
  await escribirJson('servidor', `${RAIZ}/${partidaId}/mensajes/${epoca}/${archivo}`, {
    v: 1, tipo: 'mensaje-chat', sala: partidaId, epoca, autor, enviado: contenido.enviado,
    iv: bloque.iv, datos: bloque.datos, firma,
  })
  return archivo
}

export async function cargarMensajesChat(partidaId, claves) {
  const almacen = almacenIndice()
  const carpetas = await listarPublico(almacen, `${RAIZ}/${partidaId}/mensajes`)
  const epocas = Object.keys(carpetas).map((k) => k.replace(/\/+$/, '')).filter((k) => /^\d+$/.test(k)).map(Number)
  const salida = []
  for (const ep of epocas) {
    const clave = claves[ep]
    if (!clave) continue
    const items = await listarPublico(almacen, `${RAIZ}/${partidaId}/mensajes/${ep}`)
    for (const nombre of Object.keys(items)) {
      if (!nombre.endsWith('.json')) continue
      const env = await leerPublicoJson(almacen, `${RAIZ}/${partidaId}/mensajes/${ep}/${nombre}`)
      if (!env || !env.datos || !env.autor || !env.firma) continue
      try {
        const autor = String(env.autor).toLowerCase()
        const ok = await verificar(autor, `${partidaId}|${ep}|${autor}|${env.enviado}|${env.iv}|${env.datos}`, env.firma)
        if (!ok) continue
        const claro = await descifrarBloque(clave, { iv: env.iv, datos: env.datos }, aadMensaje(partidaId, ep, autor))
        const m = JSON.parse(new TextDecoder().decode(claro))
        salida.push({
          id: nombre, epoca: ep, autor, texto: String(m.texto || ''), enviado: String(m.enviado || env.enviado || ''),
          sistema: m.sistema && typeof m.sistema === 'object'
            ? { ...m.sistema, evento: String(m.sistema.evento || ''), sujeto: String(m.sistema.sujeto || '').toLowerCase() }
            : null,
        })
      } catch (e) { /* no es de esta época o está manipulado */ }
    }
  }
  salida.sort((a, b) => String(a.enviado).localeCompare(String(b.enviado)))
  return salida
}

// ---- Miembros ----

export async function registrarMiembroChat(partidaId) {
  const mi = miDireccion()
  if (!mi) return
  const ruta = `${RAIZ}/${partidaId}/miembros/${claveUsuario(mi)}.json`
  let yaEstaba = false
  try {
    const leido = await leerJson('servidor', ruta)
    yaEstaba = Boolean(leido?.documento)
  } catch (e) { yaEstaba = false }
  await escribirJson('servidor', ruta, {
    v: 1, sala: partidaId, autor: mi, desde: new Date().toISOString(),
  })
  if (!yaEstaba) {
    try { await enviarMensajeSistemaChat(partidaId, 'entrada', mi) } catch (e) { /* sin mensaje de sistema */ }
  }
}

export async function leerMiembrosChat(partidaId) {
  const set = new Set()
  let items = {}
  try { items = await listar('servidor', `${RAIZ}/${partidaId}/miembros`) } catch (e) { items = {} }
  for (const nombre of Object.keys(items)) {
    if (!nombre.endsWith('.json')) continue
    try {
      const { documento } = await leerJson('servidor', `${RAIZ}/${partidaId}/miembros/${nombre}`)
      if (documento && documento.autor) set.add(String(documento.autor).toLowerCase())
    } catch (e) { /* ilegible */ }
  }
  return [...set]
}

// ---- Sobres de claves (rotación del anfitrión) ----

async function bolsaClaves(id) {
  // { epoca: b64url } con todas las claves aleatorias que tengo (>=1)
  return await leerClavesGuardadas(id)
}

// El anfitrión crea una época nueva con clave aleatoria y reparte la bolsa
// completa (todas las claves) a los miembros indicados.
export async function nuevaEpocaChat(partidaId, miembros, epocasOcultas = []) {
  const mi = miDireccion()
  const bolsa = await bolsaClaves(partidaId)
  const maxActual = Math.max(0, ...Object.keys(bolsa).map(Number))
  const epoca = Math.max(maxActual + 1, 1)
  const nueva = crypto.getRandomValues(new Uint8Array(32))
  bolsa[epoca] = b64url(nueva)
  await guardarClavesGuardadas(partidaId, bolsa)
  const ocultas = new Set(epocasOcultas.map(String))
  const destinos = new Set([...miembros].map((d) => String(d).toLowerCase()).filter((d) => d && d !== mi))
  for (const d of destinos) {
    // no se reparte a quien esté fuera del chat
    try {
      const env = await cifrarParaConFirma(d, new TextEncoder().encode(JSON.stringify({ v: 1, sala: partidaId, claves: bolsa })))
      const nombre = await huella(`chat:${partidaId}:${d}`)
      await escribirJson('usuario', `${RAIZ}/${partidaId}/llaves/${epoca}/${nombre}.json`, {
        v: 1, tipo: 'llave-chat', sala: partidaId, epoca, ...env,
      })
    } catch (e) { /* destinatario sin clave pública: no se le puede repartir */ }
  }
  return epoca
}

// Reparte la bolsa actual a todos los miembros que aún no tengan sobre de la
// última época en el almacén del anfitrión (nuevos miembros incluidos).
export async function repartirClavesChat(partidaId, miembros) {
  const mi = miDireccion()
  const bolsa = await bolsaClaves(partidaId)
  const epocas = Object.keys(bolsa).map(Number)
  if (!epocas.length) return
  const epoca = Math.max(...epocas)
  const destinos = new Set([...miembros].map((d) => String(d).toLowerCase()).filter((d) => d && d !== mi))
  for (const d of destinos) {
    try {
      const nombre = await huella(`chat:${partidaId}:${d}`)
      const existe = await leerJson('usuario', `${RAIZ}/${partidaId}/llaves/${epoca}/${nombre}.json`)
      if (existe && existe.documento) continue
      const env = await cifrarParaConFirma(d, new TextEncoder().encode(JSON.stringify({ v: 1, sala: partidaId, claves: bolsa })))
      await escribirJson('usuario', `${RAIZ}/${partidaId}/llaves/${epoca}/${nombre}.json`, {
        v: 1, tipo: 'llave-chat', sala: partidaId, epoca, ...env,
      })
    } catch (e) { /* sin clave pública */ }
  }
}

// Recoge sobres del anfitrión que me correspondan (no hace falta reenviar nada).
export async function sincronizarClavesChat(partidaId, anfitrion) {
  const mi = miDireccion()
  if (!mi) return false
  let cambiado = false
  try {
    await asegurarIdentidad()
    const items = await listarPublico(anfitrion, `${RAIZ}/${partidaId}/llaves`)
    const epocas = Object.keys(items).map((k) => k.replace(/\/+$/, '')).filter((k) => /^\d+$/.test(k)).map(Number)
    if (!epocas.length) return false
    const max = Math.max(...epocas)
    const guardadas = await leerClavesGuardadas(partidaId)
    const miMax = Math.max(0, ...Object.keys(guardadas).map(Number))
    if (max <= miMax) return false
    const nombre = await huella(`chat:${partidaId}:${mi}`)
    const env = await leerPublicoJson(anfitrion, `${RAIZ}/${partidaId}/llaves/${max}/${nombre}.json`)
    if (!env) return false
    const claro = await descifrarSobre(env)
    const bolsa = JSON.parse(new TextDecoder().decode(claro))
    if (bolsa && bolsa.claves && typeof bolsa.claves === 'object') {
      for (const [e, v] of Object.entries(bolsa.claves)) {
        if (Number(e) >= 1 && typeof v === 'string') { guardadas[Number(e)] = v; cambiado = true }
      }
      await guardarClavesGuardadas(partidaId, guardadas)
    }
  } catch (e) { /* sin red o sin sobre */ }
  return cambiado
}

// ---- Bienvenida para nuevos miembros cuando ya hay épocas ----

export async function pedirClavesChat(partidaId) {
  const mi = miDireccion()
  if (!mi) return
  await escribirJson('servidor', `${RAIZ}/${partidaId}/solicitudes/${claveUsuario(mi)}.json`, {
    v: 1, sala: partidaId, autor: mi, creado: new Date().toISOString(),
  })
}

export async function atenderSolicitudesChat(partidaId, miembrosValidos, prohibidos = null) {
  const mi = miDireccion()
  if (!mi) return
  const guardadas = await leerClavesGuardadas(partidaId)
  if (!Object.keys(guardadas).length) return
  let items = {}
  try { items = await listar('servidor', `${RAIZ}/${partidaId}/solicitudes`) } catch (e) { return }
  for (const nombre of Object.keys(items)) {
    if (!nombre.endsWith('.json')) continue
    try {
      const { documento } = await leerJson('servidor', `${RAIZ}/${partidaId}/solicitudes/${nombre}`)
      const autor = String(documento?.autor || '').toLowerCase()
      if (!autor || autor === mi) continue
      if (prohibidos && prohibidos.has(autor)) continue
      if (miembrosValidos && !miembrosValidos.has(autor)) continue
      const env = await cifrarParaConFirma(autor, new TextEncoder().encode(JSON.stringify({ v: 1, sala: partidaId, claves: guardadas })))
      await escribirJson('servidor', `${RAIZ}/${partidaId}/bienvenidas/${claveUsuario(autor)}/${claveUsuario(mi)}.json`, {
        v: 1, tipo: 'bienvenida-chat', sala: partidaId, ...env,
      })
    } catch (e) { /* ignorar */ }
  }
}

export async function recogerBienvenidaChat(partidaId, miembrosValidos) {
  const mi = miDireccion()
  if (!mi) return false
  let cambiado = false
  try {
    const carpeta = `${RAIZ}/${partidaId}/bienvenidas/${claveUsuario(mi)}`
    const items = await listarPublico(almacenIndice(), carpeta)
    for (const nombre of Object.keys(items)) {
      if (!nombre.endsWith('.json')) continue
      try {
        const doc = await leerPublicoJson(almacenIndice(), `${carpeta}/${nombre}`)
        if (!doc || !doc.sobre) continue
        const de = String(doc.de || '').toLowerCase()
        if (miembrosValidos && !miembrosValidos.has(de)) continue
        const claro = await descifrarSobre(doc)
        const bolsa = JSON.parse(new TextDecoder().decode(claro))
        if (!bolsa || !bolsa.claves) continue
        const guardadas = await leerClavesGuardadas(partidaId)
        for (const [e, v] of Object.entries(bolsa.claves)) {
          if (Number(e) >= 1 && typeof v === 'string' && guardadas[Number(e)] !== v) { guardadas[Number(e)] = v; cambiado = true }
        }
        if (cambiado) await guardarClavesGuardadas(partidaId, guardadas)
      } catch (e) { /* sobre de otro o inválido */ }
    }
    if (cambiado) {
      try { await borrar('servidor', `${RAIZ}/${partidaId}/solicitudes/${claveUsuario(mi)}.json`) } catch (e) { /* nada */ }
    }
  } catch (e) { /* sin red */ }
  return cambiado
}


// ---- Índice de chats en los que participo (para avisos de mensajes nuevos) ----
// Vive en mi almacén privado: playgamic/chats/mios.json
export async function leerChatsMios() {
  try {
    const { documento } = await leerJson('usuario', MIS_CHATS)
    const salas = documento && documento.salas && typeof documento.salas === 'object' ? documento.salas : {}
    return salas
  } catch (e) {
    return {}
  }
}

export async function registrarChatMio(partidaId, info = {}) {
  if (!miDireccion() || !partidaId) return
  try {
    const salas = await leerChatsMios()
    const anterior = salas[partidaId] || {}
    salas[partidaId] = {
      titulo: String(info.titulo || anterior.titulo || 'Partida'),
      anfitrion: String(info.anfitrion || anterior.anfitrion || '').toLowerCase(),
      ruta: String(info.ruta || anterior.ruta || `/partida/${partidaId}`),
      actualizado: new Date().toISOString(),
    }
    await escribirJson('usuario', MIS_CHATS, { v: 1, salas })
  } catch (e) { /* sin red: se intentará al abrir el chat */ }
}

export async function olvidarChatMio(partidaId) {
  if (!miDireccion() || !partidaId) return
  try {
    const salas = await leerChatsMios()
    if (!salas[partidaId]) return
    delete salas[partidaId]
    await escribirJson('usuario', MIS_CHATS, { v: 1, salas })
  } catch (e) { /* nada */ }
}
