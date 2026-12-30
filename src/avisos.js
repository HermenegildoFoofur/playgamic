import { reactive } from 'vue'
import { rs, listar, leerJson, borrar, activarCuenta } from './rs.js'
import { leerPublicoJson, listarPublico } from './publico.js'
import { claveUsuario, leerPartidaPublica } from './partidas.js'
import { cargarConversacion } from './mensajes.js'
import { cargarJugador, jugadorDe, rutaMensaje, rutaPerfil } from './jugadores.js'
import {
  misClavesChat, cargarMensajesChat, sincronizarClavesChat, pedirClavesChat,
  recogerBienvenidaChat, leerChatsMios, registrarChatMio,
} from './chats.js'
import { descifrarSobre } from './claves.js'
import { listarTodosGrupos, cargarMensajesGrupo, textoSistemaGrupo } from './grupos.js'
import { t } from './i18n.js'

export const avisos = reactive({
  dm: [],
  chats: [],
  invitaciones: [],
  eventos: [],
  grupos: [],
  todos: [],
  historial: [],
  total: 0,
  permiso: (typeof Notification !== 'undefined' ? Notification.permission : 'no'),
  revisando: false,
  ultimaRevision: '',
})

// Tipos de aviso del sistema (notificación nativa). Se guardan por
// dispositivo, igual que el permiso de notificaciones del navegador.
export const TIPOS_SISTEMA = ['dm', 'chat', 'grupo', 'invitacion', 'evento']
export const preferenciasSistema = reactive({ dm: true, chat: true, grupo: true, invitacion: true, evento: true })
try {
  const crudo = JSON.parse(localStorage.getItem('playgamic:avisos:sistema') || '{}') || {}
  for (const tipo of TIPOS_SISTEMA) {
    if (Object.prototype.hasOwnProperty.call(crudo, tipo)) preferenciasSistema[tipo] = crudo[tipo] !== false
  }
} catch (e) { /* valores por defecto */ }

export function guardarPreferenciasSistema() {
  try {
    const datos = {}
    for (const tipo of TIPOS_SISTEMA) datos[tipo] = preferenciasSistema[tipo] !== false
    localStorage.setItem('playgamic:avisos:sistema', JSON.stringify(datos))
  } catch (e) { /* sin almacenamiento */ }
}

const almacenIndice = () => String(rs.almacenes.servidor?.direccion || 'playgamic@remotestorage.eines.net').toLowerCase()
const miDireccion = () => String(rs.almacenes.usuario?.direccion || '').toLowerCase()
const prefijo = () => `playgamic:avisos:${miDireccion()}`

function leerMapa(nombre) {
  try {
    const v = JSON.parse(localStorage.getItem(`${prefijo()}:${nombre}`) || '{}')
    return v && typeof v === 'object' ? v : {}
  } catch (e) { return {} }
}
function guardarMapa(nombre, valor) {
  try { localStorage.setItem(`${prefijo()}:${nombre}`, JSON.stringify(valor)) } catch (e) { /* nada */ }
}
const hace24h = () => new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString()
// Historial de notificaciones (se conserva aunque se marquen como leídas).
const HISTORIAL_MAX = 200
let historialDe = null

function idNotificacion(a) {
  return String(a?.id || `${a?.clave || ''}:${a?.enviado || ''}`)
}

function guardarHistorial() {
  try { localStorage.setItem(`${prefijo()}:historial`, JSON.stringify(avisos.historial)) } catch (e) { /* nada */ }
  refrescarHistorialTodos()
}

// Historial de todas las cuentas conectadas, con la cuenta en cada aviso.
export function refrescarHistorialTodos() {
  const cuentas = []
  for (const c of (rs.cuentas || [])) {
    const d = String(c && c.direccion ? c.direccion : '').toLowerCase()
    if (d && !cuentas.includes(d)) cuentas.push(d)
  }
  const act = miDireccion()
  if (act && !cuentas.includes(act)) cuentas.push(act)
  const todos = []
  for (const d of cuentas) {
    let lista = []
    if (d === act) {
      lista = avisos.historial
    } else {
      try {
        const crudo = JSON.parse(localStorage.getItem(`playgamic:avisos:${d}:historial`) || '[]')
        if (Array.isArray(crudo)) lista = crudo.filter((x) => x && typeof x === 'object' && x.id)
      } catch (e) { lista = [] }
    }
    for (const h of lista || []) {
      if (!h || typeof h !== 'object' || !h.id) continue
      todos.push({ ...h, cuenta: d, idGlobal: `${d}::${h.id}` })
    }
  }
  todos.sort((a, b) => String(b.enviado || '').localeCompare(String(a.enviado || '')))
  avisos.todos = todos
  recalcular()
}

export function cargarHistorialAvisos() {
  const m = miDireccion()
  if (historialDe === m) return
  historialDe = m
  let lista = []
  try {
    const crudo = JSON.parse(localStorage.getItem(`${prefijo()}:historial`) || '[]')
    if (Array.isArray(crudo)) lista = crudo.filter((x) => x && typeof x === 'object' && x.id && x.clave)
  } catch (e) { lista = [] }
  avisos.historial = lista.slice(0, HISTORIAL_MAX)
  // Los avisos de eventos pendientes se reconstruyen del historial local:
  // el archivo cifrado del servidor ya se consumió al recibirlo.
  let restaurado = false
  for (const h of avisos.historial) {
    if (h.tipo !== 'evento' || h.leido) continue
    if (avisos.eventos.some((x) => x.clave === h.clave)) continue
    avisos.eventos.push({ ...h, noLeidos: Number(h.noLeidos) || 1 })
    restaurado = true
  }
  if (restaurado) recalcular()
  refrescarHistorialTodos()
}

function registrarHistorial(a) {
  if (!a || !a.clave) return
  cargarHistorialAvisos()
  const id = idNotificacion(a)
  const descartadas = leerMapa('descartadas')
  if (descartadas[id]) return
  const existente = avisos.historial.find((x) => x.id === id)
  const datos = {
    id,
    tipo: a.tipo || '',
    clave: a.clave,
    otro: a.otro || '',
    partidaId: a.partidaId || '',
    nombre: a.nombre || '',
    titulo: a.titulo || '',
    texto: a.texto || '',
    enviado: a.enviado || '',
    ruta: a.ruta || '',
    noLeidos: Number(a.noLeidos) || 0,
  }
  if (existente) {
    const conservaLeido = Boolean(existente.leido)
    Object.assign(existente, datos, {
      leido: conservaLeido || Boolean(a.leido),
      noLeidos: conservaLeido || a.leido ? 0 : datos.noLeidos,
    })
  } else {
    avisos.historial.unshift({ ...datos, leido: Boolean(a.leido) })
    if (avisos.historial.length > HISTORIAL_MAX) avisos.historial.length = HISTORIAL_MAX
  }
  guardarHistorial()
}

function marcarHistorialLeidoPorId(id) {
  cargarHistorialAvisos()
  const h = avisos.historial.find((x) => x.id === id)
  if (!h) return
  if (!h.leido || Number(h.noLeidos) > 0) {
    h.leido = true
    h.noLeidos = 0
    guardarHistorial()
  }
}

function marcarHistorialLeidoHasta(clave, enviado) {
  cargarHistorialAvisos()
  const limite = String(enviado || '')
  let cambio = false
  for (const h of avisos.historial) {
    if (h.clave !== clave || h.leido) continue
    if (limite && String(h.enviado) > limite) continue
    h.leido = true
    h.noLeidos = 0
    cambio = true
  }
  if (cambio) guardarHistorial()
}

function registrarDescartadas(ids) {
  const desc = leerMapa('descartadas')
  for (const id of ids) desc[id] = Date.now()
  const claves = Object.keys(desc)
  if (claves.length > 300) {
    claves.sort((a, b) => desc[a] - desc[b]).slice(0, claves.length - 250).forEach((k) => delete desc[k])
  }
  guardarMapa('descartadas', desc)
}

function silenciarActivo(a) {
  if (!a) return
  if (a.tipo === 'dm') {
    if (a.otro) marcarDMLeido(a.otro, [{ enviado: a.enviado }])
    avisos.dm = avisos.dm.filter((x) => x.clave !== a.clave)
  } else if (a.tipo === 'chat') {
    if (a.partidaId) marcarChatLeido(a.partidaId, [{ enviado: a.enviado }])
    avisos.chats = avisos.chats.filter((x) => x.clave !== a.clave)
  } else if (a.tipo === 'invitacion') {
    const vistos = leerMapa('vistos')
    vistos[a.clave] = Date.now()
    guardarMapa('vistos', vistos)
    avisos.invitaciones = avisos.invitaciones.filter((x) => x.clave !== a.clave)
  } else if (a.tipo === 'evento') {
    avisos.eventos = avisos.eventos.filter((x) => x.clave !== a.clave)
  } else if (a.tipo === 'grupo') {
    if (a.otro) marcarGrupoLeido(a.otro, [{ enviado: a.enviado }])
  } else if (a.tipo === 'grupo-alta') {
    const vistos = leerMapa('vistos')
    vistos[a.clave] = Date.now()
    guardarMapa('vistos', vistos)
    avisos.grupos = avisos.grupos.filter((x) => x.clave !== a.clave)
  } else if (a.tipo === 'grupo-invitacion') {
    const vistos = leerMapa('vistos')
    vistos[a.clave] = Date.now()
    guardarMapa('vistos', vistos)
    avisos.grupos = avisos.grupos.filter((x) => x.clave !== a.clave)
  }
}

export function borrarNotificacion(id) {
  cargarHistorialAvisos()
  const claveId = String(id || '')
  if (!claveId) return
  const activos = [...avisos.dm, ...avisos.chats, ...avisos.invitaciones, ...avisos.eventos, ...avisos.grupos]
    .filter((a) => idNotificacion(a) === claveId)
  registrarDescartadas([claveId])
  avisos.historial = avisos.historial.filter((x) => x.id !== claveId)
  guardarHistorial()
  for (const a of activos) silenciarActivo(a)
  recalcular()
}

export function borrarNotificaciones(ids = null) {
  cargarHistorialAvisos()
  const elegidos = ids === null
    ? avisos.historial.map((x) => x.id)
    : (Array.isArray(ids) ? ids.map(String) : [])
  if (!elegidos.length) return
  const set = new Set(elegidos)
  registrarDescartadas(elegidos)
  avisos.historial = avisos.historial.filter((x) => !set.has(x.id))
  guardarHistorial()
  const activos = [...avisos.dm, ...avisos.chats, ...avisos.invitaciones, ...avisos.eventos, ...avisos.grupos]
    .filter((a) => set.has(idNotificacion(a)))
  for (const a of activos) silenciarActivo(a)
  recalcular()
}


export function borrarNotificacionDeCuenta(id, cuenta) {
  const claveId = String(id || '')
  const d = String(cuenta || '').trim().toLowerCase()
  if (!claveId) return
  if (!d || d === miDireccion()) { borrarNotificacion(claveId); return }
  try {
    const clave = `playgamic:avisos:${d}:historial`
    const crudo = JSON.parse(localStorage.getItem(clave) || '[]')
    const filtrada = Array.isArray(crudo) ? crudo.filter((x) => String(x && x.id) !== claveId) : []
    localStorage.setItem(clave, JSON.stringify(filtrada))
    let desc = {}
    try { desc = JSON.parse(localStorage.getItem(`playgamic:avisos:${d}:descartadas`) || '{}') || {} } catch (e) { desc = {} }
    desc[claveId] = Date.now()
    localStorage.setItem(`playgamic:avisos:${d}:descartadas`, JSON.stringify(desc))
  } catch (e) { /* sin almacenamiento */ }
  refrescarHistorialTodos()
}

export function borrarNotificacionesDeCuenta(ids, cuenta) {
  const d = String(cuenta || '').trim().toLowerCase()
  const lista = Array.isArray(ids) ? ids.map(String) : []
  if (!d || !lista.length) return
  if (d === miDireccion()) { borrarNotificaciones(lista); return }
  try {
    const clave = `playgamic:avisos:${d}:historial`
    const crudo = JSON.parse(localStorage.getItem(clave) || '[]')
    const set = new Set(lista)
    const filtrada = Array.isArray(crudo) ? crudo.filter((x) => !set.has(String(x && x.id))) : []
    localStorage.setItem(clave, JSON.stringify(filtrada))
    let desc = {}
    try { desc = JSON.parse(localStorage.getItem(`playgamic:avisos:${d}:descartadas`) || '{}') || {} } catch (e) { desc = {} }
    for (const id of lista) desc[id] = Date.now()
    localStorage.setItem(`playgamic:avisos:${d}:descartadas`, JSON.stringify(desc))
  } catch (e) { /* sin almacenamiento */ }
  refrescarHistorialTodos()
}

function recalcular() {
  let total
  if (avisos.todos.length) {
    total = avisos.todos.reduce((n, a) => n + (a.leido ? 0 : (Number(a.noLeidos) || 1)), 0)
  } else {
    total = [...avisos.dm, ...avisos.chats, ...avisos.invitaciones, ...avisos.eventos, ...avisos.grupos]
      .reduce((n, a) => n + (Number(a.noLeidos) || 0), 0)
  }
  avisos.total = total
  actualizarBadgeApp(total)
}
function actualizarBadgeApp(total) {
  try {
    if (total > 0 && typeof navigator.setAppBadge === 'function') {
      const r = navigator.setAppBadge(total)
      if (r && typeof r.catch === 'function') r.catch(() => {})
    } else if (total === 0 && typeof navigator.clearAppBadge === 'function') {
      const r = navigator.clearAppBadge()
      if (r && typeof r.catch === 'function') r.catch(() => {})
    }
  } catch (e) { /* nada */ }
}

export function anunciarInvitacion(inv) {
  if (!inv || !inv.ruta) return
  const clave = `inv:${inv.ruta}`
  if (avisos.invitaciones.some((x) => x.clave === clave)) return
  const vistos = leerMapa('vistos')
  if (vistos[clave]) return
  const nombre = jugadorDe(inv.de)?.nombre || String(inv.de || '').split('@')[0] || '?'
  const ruta = inv.rutaPagina || (inv.publica && inv.partida ? `/partida/${inv.partida}` : '/')
  const item = {
    tipo: 'invitacion',
    clave,
    titulo: inv.titulo || t('una partida'),
    nombre,
    texto: inv.privada ? t('avisos.invitacionPrivada') : t('avisos.invitacionPublica'),
    enviado: inv.creada || new Date().toISOString(),
    noLeidos: 1,
    ruta,
  }
  avisos.invitaciones.push(item)
  registrarHistorial(item)
  recalcular()
  notificarNavegador(clave, t('avisos.tituloInvitacion'), `${nombre}: ${item.titulo}`, ruta, 'invitacion')
}

export function quitarAvisoInvitacion(ruta) {
  const clave = `inv:${ruta}`
  const vistos = leerMapa('vistos')
  vistos[clave] = Date.now()
  guardarMapa('vistos', vistos)
  avisos.invitaciones = avisos.invitaciones.filter((x) => x.ruta !== ruta)
  cargarHistorialAvisos()
  let cambio = false
  for (const h of avisos.historial) {
    if (h.tipo === 'invitacion' && h.ruta === ruta && (!h.leido || Number(h.noLeidos) > 0)) {
      h.leido = true
      h.noLeidos = 0
      cambio = true
    }
  }
  if (cambio) guardarHistorial()
  recalcular()
}

export function marcarAvisoVisto(a) {
  if (!a) return
  // Las invitaciones a grupos siguen pendientes hasta aceptarlas o rechazarlas.
  if (a.tipo === 'grupo-invitacion') return
  cargarHistorialAvisos()
  const id = idNotificacion(a)
  const activo = [...avisos.dm, ...avisos.chats, ...avisos.invitaciones, ...avisos.eventos, ...avisos.grupos]
    .find((x) => idNotificacion(x) === id)
  if (activo) {
    if (activo.tipo === 'dm') {
      if (activo.otro) marcarDMLeido(activo.otro, [{ enviado: activo.enviado }])
      avisos.dm = avisos.dm.filter((x) => x.clave !== activo.clave)
    } else if (activo.tipo === 'chat') {
      if (activo.partidaId) marcarChatLeido(activo.partidaId, [{ enviado: activo.enviado }])
      avisos.chats = avisos.chats.filter((x) => x.clave !== activo.clave)
    } else if (activo.tipo === 'invitacion') {
      const vistos = leerMapa('vistos')
      vistos[activo.clave] = Date.now()
      guardarMapa('vistos', vistos)
      avisos.invitaciones = avisos.invitaciones.filter((x) => x.clave !== activo.clave)
    } else if (activo.tipo === 'evento') {
      avisos.eventos = avisos.eventos.filter((x) => x.clave !== activo.clave)
    } else if (activo.tipo === 'grupo') {
      if (activo.otro) marcarGrupoLeido(activo.otro, [{ enviado: activo.enviado }])
    } else if (activo.tipo === 'grupo-alta') {
      const vistos = leerMapa('vistos')
      vistos[activo.clave] = Date.now()
      guardarMapa('vistos', vistos)
      avisos.grupos = avisos.grupos.filter((x) => x.clave !== activo.clave)
    }
    activo.noLeidos = 0
  }
  if (['dm', 'chat', 'invitacion', 'evento', 'grupo', 'grupo-alta'].includes(a.tipo)) a.noLeidos = 0
  marcarHistorialLeidoPorId(id)
  recalcular()
}

export function marcarRutaVista(ruta) {
  const r = String(ruta || '/')
  if (!r) return
  cargarHistorialAvisos()
  for (const h of avisos.historial) {
    if (h.ruta === r && !h.leido) marcarHistorialLeidoPorId(h.id)
  }
  const items = [...avisos.dm, ...avisos.chats, ...avisos.invitaciones, ...avisos.eventos, ...avisos.grupos]
  for (const a of items) {
    if (a.tipo === 'grupo-invitacion') continue
    if (a.ruta && a.ruta === r) marcarAvisoVisto(a)
  }
}

export function registrarContactoDM(otro) {
  const d = String(otro || '').trim().toLowerCase()
  if (!d.includes('@')) return
  const contactos = leerMapa('contactos')
  if (contactos[d]) return
  contactos[d] = true
  guardarMapa('contactos', contactos)
}

export function marcarDMLeido(otro, mensajes = []) {
  const d = String(otro || '').trim().toLowerCase()
  if (!d) return
  registrarContactoDM(d)
  const max = mensajes.reduce((m, x) => String(x.enviado || '') > m ? String(x.enviado || '') : m, '') || new Date().toISOString()
  const leido = leerMapa('leidoDM')
  if (!leido[d] || max > leido[d]) {
    leido[d] = max
    guardarMapa('leidoDM', leido)
  }
  if (avisos.dm.some((a) => a.otro === d)) {
    avisos.dm = avisos.dm.filter((a) => a.otro !== d)
    recalcular()
  }
  cargarHistorialAvisos()
  marcarHistorialLeidoHasta(`dm:${d}`, max)
}

export function marcarChatLeido(partidaId, mensajes = []) {
  const id = String(partidaId || '')
  if (!id) return
  const max = mensajes.reduce((m, x) => String(x.enviado || '') > m ? String(x.enviado || '') : m, '') || new Date().toISOString()
  const leido = leerMapa('leidoChat')
  const nuevo = !leido[id] || max > leido[id]
  if (nuevo) {
    leido[id] = max
    guardarMapa('leidoChat', leido)
  }
  if (avisos.chats.some((a) => a.partidaId === id)) {
    avisos.chats = avisos.chats.filter((a) => a.partidaId !== id)
    recalcular()
  }
  cargarHistorialAvisos()
  marcarHistorialLeidoHasta(`chat:${id}`, max)
}

export function marcarGrupoLeido(id, mensajes = []) {
  const gid = String(id || '')
  if (!gid) return
  const max = mensajes.reduce((m, x) => String(x.enviado || '') > m ? String(x.enviado || '') : m, '') || new Date().toISOString()
  const leido = leerMapa('leidoGrupo')
  if (!leido[gid] || max > leido[gid]) {
    leido[gid] = max
    guardarMapa('leidoGrupo', leido)
  }
  const vistos = leerMapa('vistos')
  vistos[`grupo-alta:${gid}`] = Date.now()
  guardarMapa('vistos', vistos)
  if (avisos.grupos.some((a) => a.otro === gid || a.clave === `grupo:${gid}`)) {
    avisos.grupos = avisos.grupos.filter((a) => a.otro !== gid && a.clave !== `grupo:${gid}`)
    recalcular()
  }
  cargarHistorialAvisos()
  marcarHistorialLeidoHasta(`grupo:${gid}`, max)
  marcarHistorialLeidoHasta(`grupo-alta:${gid}`, '')
}

export function quitarAvisoInvitacionGrupo(id) {
  const gid = String(id || '')
  if (!gid) return
  const clave = `grupo-invitacion:${gid}`
  const vistos = leerMapa('vistos')
  vistos[clave] = Date.now()
  guardarMapa('vistos', vistos)
  if (avisos.grupos.some((a) => a.clave === clave)) {
    avisos.grupos = avisos.grupos.filter((a) => a.clave !== clave)
    recalcular()
  }
  cargarHistorialAvisos()
  marcarHistorialLeidoHasta(clave, '')
}

export function refrescarPermisoNotificaciones() {
  avisos.permiso = (typeof Notification !== 'undefined' ? Notification.permission : 'no')
}

export async function pedirPermisoNotificaciones() {
  if (typeof Notification === 'undefined') {
    avisos.permiso = 'no'
    return avisos.permiso
  }
  try {
    const p = await new Promise((resolve) => {
      let resuelto = false
      const acabar = (valor) => { if (!resuelto) { resuelto = true; resolve(valor) } }
      try {
        const ret = Notification.requestPermission(acabar)
        if (ret && typeof ret.then === 'function') ret.then(acabar).catch(() => acabar(Notification.permission))
      } catch (e) { acabar(Notification.permission) }
    })
    avisos.permiso = p || Notification.permission
  } catch (e) {
    avisos.permiso = (typeof Notification !== 'undefined' ? Notification.permission : 'no')
  }
  return avisos.permiso
}

export function irARuta(ruta) {
  try {
    window.dispatchEvent(new CustomEvent('playgamic:ir', { detail: { ruta } }))
  } catch (e) {
    window.location.assign(`${import.meta.env.BASE_URL}${String(ruta || '').replace(/^\//, '')}`)
  }
}

async function mostrarNotificacion(titulo, cuerpo, ruta, clave, cuenta) {
  const base = import.meta.env.BASE_URL || '/'
  const deCuenta = String(cuenta || '').toLowerCase()
  const opciones = {
    body: deCuenta ? `${deCuenta} · ${cuerpo}` : cuerpo,
    icon: `${base}notificacion.png`,
    badge: `${base}notificacion.png`,
    tag: clave,
    data: { ruta, cuenta: deCuenta },
  }
  // En Android/PWA new Notification() no vale: hay que usar el service worker.
  if ('serviceWorker' in navigator) {
    try {
      let reg = await navigator.serviceWorker.getRegistration()
      if (!reg) {
        reg = await Promise.race([
          navigator.serviceWorker.ready,
          new Promise((r) => setTimeout(() => r(null), 2500)),
        ])
      }
      if (reg && typeof reg.showNotification === 'function') {
        await reg.showNotification(titulo, opciones)
        return true
      }
    } catch (e) { /* probar constructor normal */ }
  }
  try {
    const n = new Notification(titulo, opciones)
    n.onclick = () => {
      try { window.focus() } catch (e) { /* nada */ }
      if (deCuenta && deCuenta !== String(rs.cuentaActiva || '').toLowerCase() && activarCuenta(deCuenta)) {
        refrescarAvisosCuenta()
      }
      irARuta(ruta)
      try { n.close() } catch (e) { /* nada */ }
    }
    return true
  } catch (e) {
    return false
  }
}

function notificarNavegador(clave, titulo, cuerpo, ruta, tipo = 'evento') {
  if (typeof Notification === 'undefined') return
  if (preferenciasSistema[tipo] === false) return
  const notificados = leerMapa('notificados')
  if (notificados[clave]) return
  notificados[clave] = Date.now()
  const claves = Object.keys(notificados)
  if (claves.length > 120) {
    claves.sort((a, b) => notificados[a] - notificados[b]).slice(0, claves.length - 100).forEach((k) => delete notificados[k])
  }
  guardarMapa('notificados', notificados)

  const cuenta = miDireccion()
  const mostrar = () => mostrarNotificacion(titulo, cuerpo, ruta, clave, cuenta).catch(() => {})
  if (Notification.permission === 'granted') {
    mostrar()
    return
  }
  // Si aún no ha decidido si activar las notificaciones (por ejemplo en Android),
  // al llegar una notificación nueva se le pide el permiso del sistema.
  if (Notification.permission === 'default') {
    pedirPermisoNotificaciones().then((permiso) => {
      if (permiso === 'granted' || Notification.permission === 'granted') mostrar()
    }).catch(() => {})
  }
}

// Descubre remitentes de mensajes directos aunque no exista el puntero del
// indexador: mira la carpeta de mensajes de cada usuario del índice del servidor.
async function descubrirDMsLegacy(mi, candidatos, contactos) {
  try {
    const items = await listar('servidor', 'playgamic/usuarios')
    const nombres = Object.keys(items || {}).filter((n) => n.endsWith('.json'))
    let nuevos = false
    for (const nombre of nombres) {
      try {
        const { documento } = await leerJson('servidor', `playgamic/usuarios/${nombre}`)
        const otro = String(documento?.direccion || '').toLowerCase()
        if (!otro || otro === mi || candidatos.has(otro)) continue
        const carpeta = await listarPublico(otro, `public/playgamic/mensajes/${claveUsuario(mi)}`)
        if (Object.keys(carpeta).some((k) => k.endsWith('.json'))) {
          candidatos.add(otro)
          if (!contactos[otro]) { contactos[otro] = true; nuevos = true }
        }
      } catch (e) { /* usuario ilegible */ }
    }
    if (nuevos) guardarMapa('contactos', contactos)
  } catch (e) { /* sin índice de usuarios */ }
}

const solicitudesPedidas = new Map()

async function descubrirChatsLegacy(mi, chats) {
  // Descubre una vez cada rato los chats en los que ya figuraba como miembro
  // antes de existir el índice playgamic/chats/mios.json.
  const raiz = await listarPublico(almacenIndice(), 'public/playgamic/chats')
  const ids = [...new Set(Object.keys(raiz).map((k) => k.replace(/\/+$/, '')).filter(Boolean))]
  for (const id of ids) {
    if (chats[id]) continue
    try {
      const soy = await leerPublicoJson(almacenIndice(), `public/playgamic/chats/${id}/miembros/${claveUsuario(mi)}.json`)
      if (!soy) continue
      let titulo = 'Partida'
      let anfitrion = ''
      let ruta = `/partida/${id}`
      try {
        const p = await leerPartidaPublica(id)
        if (p) {
          titulo = String(p.titulo || titulo)
          anfitrion = String(p.autor || '')
          if (p.privada) {
            const [u, h] = anfitrion.split('@')
            if (u && h) ruta = `/privada/${h}/${u}/${id}`
          }
        }
      } catch (e) { /* sin partida pública */ }
      chats[id] = { titulo, anfitrion, ruta }
      await registrarChatMio(id, chats[id])
    } catch (e) { /* siguiente */ }
  }
}

async function revisarEventos(mi) {
  const carpeta = `public/playgamic/eventos/${claveUsuario(mi)}`
  let items = {}
  try { items = await listar('servidor', carpeta) } catch (e) { return }
  for (const nombre of Object.keys(items || {})) {
    if (!nombre.endsWith('.json')) continue
    const rutaArchivo = `${carpeta}/${nombre}`
    try {
      const { documento } = await leerJson('servidor', rutaArchivo)
      if (!documento || !documento.sobre) continue
      const claro = await descifrarSobre(documento)
      const ev = JSON.parse(new TextDecoder().decode(claro))
      const actor = String(ev.actor || documento.de || '').toLowerCase()
      if (actor) { try { await cargarJugador(actor) } catch (e) { /* nada */ } }
      const nombreActor = jugadorDe(actor)?.nombre || actor.split('@')[0] || '?'
      const esEventoGrupo = ['grupo-eliminado', 'grupo-expulsion', 'grupo-propietario'].includes(ev.tipo)
      const titulo = ev.tipo === 'seguidor'
        ? t('Nuevo seguidor')
        : (esEventoGrupo ? String(ev.titulo || t('Grupo')) : String(ev.titulo || t('Partida')))
      let texto = ''
      let sujetoNombre = ''
      if (ev.sujeto) {
        try { await cargarJugador(ev.sujeto) } catch (e) { /* nada */ }
        sujetoNombre = jugadorDe(ev.sujeto)?.nombre || String(ev.sujeto).split('@')[0]
      }
      if (ev.tipo === 'grupo-eliminado') texto = t('evento.grupoEliminado', { nombre: nombreActor, titulo })
      else if (ev.tipo === 'grupo-expulsion') texto = t('evento.grupoExpulsion', { nombre: nombreActor, titulo })
      else if (ev.tipo === 'grupo-propietario') {
        texto = String(ev.sujeto || '').toLowerCase() === mi
          ? t('evento.grupoPropietarioYo', { nombre: nombreActor, titulo })
          : t('evento.grupoPropietario', { nombre: nombreActor, sujeto: sujetoNombre, titulo })
      }
      else if (ev.tipo === 'expulsion') texto = t('evento.expulsion', { nombre: nombreActor, titulo })
      else if (ev.tipo === 'apunte') texto = t('evento.apunte', { nombre: nombreActor, titulo })
      else if (ev.tipo === 'desapunte') texto = t('evento.desapunte', { nombre: nombreActor, titulo })
      else if (ev.tipo === 'partida-nueva') texto = t('evento.partidaNueva', { nombre: nombreActor, titulo })
      else if (ev.tipo === 'seguidor') texto = t('evento.seguidor', { nombre: nombreActor })
      if (!texto) { await borrar('servidor', rutaArchivo).catch(() => {}); continue }
      const id = String(documento.id || nombre.replace(/\.json$/, ''))
      const clave = `evento:${id}`
      let ruta = ev.tipo === 'seguidor' ? rutaPerfil(actor) : `/partida/${ev.partidaId}`
      if (esEventoGrupo) {
        ruta = (ev.tipo === 'grupo-propietario' && ev.grupoId) ? `/grupo/${encodeURIComponent(ev.grupoId)}` : '/comunidad'
      } else if (ev.tipo !== 'seguidor' && ev.privada) {
        const anfitrion = String(ev.anfitrion || '').toLowerCase()
        const [u, ...resto] = anfitrion.split('@')
        const h = resto.join('@')
        if (u && h) ruta = `/privada/${encodeURIComponent(h)}/${encodeURIComponent(u)}/${encodeURIComponent(ev.partidaId)}`
      }
      const item = {
        tipo: 'evento',
        clave,
        nombre: nombreActor,
        titulo,
        texto,
        enviado: ev.creada || documento.creada || new Date().toISOString(),
        ruta,
        noLeidos: 1,
      }
      if (!avisos.eventos.some((x) => x.clave === clave)) {
        avisos.eventos.push(item)
        registrarHistorial(item)
        recalcular()
        notificarNavegador(clave, t('avisos.tituloEvento'), texto, ruta, 'evento')
      }
      try { await borrar('servidor', rutaArchivo) } catch (e) { /* nada */ }
    } catch (e) { /* evento ilegible o de otra persona */ }
  }
}

let revisandoDesde = 0
let generacionAvisos = 0

export function refrescarAvisosCuenta() {
  generacionAvisos++
  historialDe = null
  avisos.dm = []
  avisos.chats = []
  avisos.invitaciones = []
  avisos.eventos = []
  avisos.grupos = []
  avisos.total = 0
  avisos.historial = []
  avisos.ultimaRevision = ''
  avisos.revisando = false
  revisandoDesde = 0
  actualizarBadgeApp(0)
  cargarHistorialAvisos()
  refrescarHistorialTodos()
  return revisarAvisos()
}

export async function revisarAvisos() {
  // Si una revisión se quedó colgada (una descarga sin respuesta), a los 25 s
  // se permite otra para que los avisos no dejen de refrescarse hasta recargar.
  if (avisos.revisando && Date.now() - revisandoDesde < 25000) return
  const mi = miDireccion()
  if (!mi || !rs.almacenes.usuario?.token || !rs.almacenes.servidor?.token) {
    return
  }
  const gen = generacionAvisos
  avisos.revisando = true
  revisandoDesde = Date.now()
  try {
    const contactos = leerMapa('contactos')
    const leidoDM = leerMapa('leidoDM')
    const leidoChat = leerMapa('leidoChat')

    // ---- Mensajes directos ----
    const candidatos = new Set(Object.keys(contactos).filter((d) => d && d !== mi))
    const punterosDM = new Map()
    const punteros = await listarPublico(almacenIndice(), `public/playgamic/avisos/${claveUsuario(mi)}`)
    for (const nombre of Object.keys(punteros)) {
      if (!nombre.endsWith('.json')) continue
      try {
        const doc = await leerPublicoJson(almacenIndice(), `public/playgamic/avisos/${claveUsuario(mi)}/${nombre}`)
        const de = String(doc?.de || '').toLowerCase()
        if (de && de !== mi) {
          candidatos.add(de)
          punterosDM.set(de, String(doc.enviado || ''))
        }
      } catch (e) { /* ilegible */ }
    }
    try {
      const claveDescDM = `${prefijo()}:descubrirDM`
      const ultimaDM = Number(localStorage.getItem(claveDescDM) || 0)
      if (Date.now() - ultimaDM > 20 * 1000) {
        await descubrirDMsLegacy(mi, candidatos, contactos)
        try { localStorage.setItem(claveDescDM, String(Date.now())) } catch (e) { /* nada */ }
      }
    } catch (e) { /* sin escaneo legacy */ }

    const dm = []
    const limite = hace24h()
    for (const otro of candidatos) {
      try {
        const desde = leidoDM[otro] || limite
        const mensajes = await cargarConversacion(otro).catch(() => [])
        const noLeidos = mensajes.filter((m) => String(m.de || '').toLowerCase() !== mi && String(m.enviado || '') > desde)
        let ultimo = noLeidos.length ? noLeidos[noLeidos.length - 1] : null
        let total = noLeidos.length
        if (!ultimo) {
          const enviadoPuntero = punterosDM.get(otro) || ''
          if (enviadoPuntero && enviadoPuntero > desde && enviadoPuntero >= limite) {
            ultimo = { texto: t('Tienes un mensaje nuevo.'), enviado: enviadoPuntero }
            total = 1
          }
        }
        if (!ultimo) continue
        let contactoNuevo = false
        if (!contactos[otro]) { contactos[otro] = true; contactoNuevo = true }
        try { await cargarJugador(otro) } catch (e) { /* nada */ }
        const ruta = `${rutaMensaje(otro)}?mensaje=${encodeURIComponent(String(ultimo.enviado || ''))}`
        const entrada = {
          tipo: 'dm',
          clave: `dm:${otro}`,
          otro,
          nombre: jugadorDe(otro)?.nombre || otro.split('@')[0],
          texto: String(ultimo.texto || ''),
          enviado: String(ultimo.enviado || ''),
          noLeidos: total,
          ruta,
        }
        dm.push(entrada)
        registrarHistorial(entrada)
        if (entrada.enviado >= limite) {
          notificarNavegador(`dm:${otro}:${entrada.enviado}`, t('avisosNuevoMensajeDe', { nombre: entrada.nombre }), entrada.texto || t('Te ha escrito un mensaje.'), ruta, 'dm')
        }
        if (contactoNuevo) guardarMapa('contactos', contactos)
      } catch (e) { /* conversación no disponible */ }
    }
    // ---- Chats de partidas ----
    const chats = await leerChatsMios().catch(() => ({}))
    try {
      const claveDesc = `${prefijo()}:descubrir`
      const ultima = Number(localStorage.getItem(claveDesc) || 0)
      if (Date.now() - ultima > 5 * 60 * 1000) {
        await descubrirChatsLegacy(mi, chats)
        try { localStorage.setItem(claveDesc, String(Date.now())) } catch (e) { /* nada */ }
      }
    } catch (e) { /* sin lista de chats */ }

    const listaChats = []
    for (const [partidaId, info] of Object.entries(chats)) {
      try {
        const anfitrion = String(info?.anfitrion || '').toLowerCase()
        if (anfitrion && anfitrion !== mi) {
          try { await sincronizarClavesChat(partidaId, anfitrion) } catch (e) { /* nada */ }
        }
        let claves = await misClavesChat(partidaId)
        if (anfitrion && anfitrion !== mi) {
          try {
            const llaves = await listarPublico(anfitrion, `public/playgamic/chats/${partidaId}/llaves`)
            const eps = Object.keys(llaves).map((k) => k.replace(/\/+$/, '')).filter((k) => /^\d+$/.test(k)).map(Number)
            const maxDel = eps.length ? Math.max(...eps) : 0
            const maxMia = Math.max(...Object.keys(claves).map(Number))
            if (maxDel > maxMia) {
              await recogerBienvenidaChat(partidaId)
              claves = await misClavesChat(partidaId)
              const maxTras = Math.max(...Object.keys(claves).map(Number))
              const ultimaPeticion = solicitudesPedidas.get(partidaId) || 0
              if (maxDel > maxTras && Date.now() - ultimaPeticion > 2 * 60 * 1000) {
                solicitudesPedidas.set(partidaId, Date.now())
                try { await pedirClavesChat(partidaId) } catch (e) { /* nada */ }
              }
            }
          } catch (e) { /* sin llaves del anfitrión */ }
        }
        const mensajes = await cargarMensajesChat(partidaId, claves)
        const ajenos = mensajes.filter((m) => !m.sistema && String(m.autor || '').toLowerCase() !== mi)
        const desde = leidoChat[partidaId] || limite
        const noLeidos = ajenos.filter((m) => String(m.enviado || '') > desde)
        if (!noLeidos.length) continue
        const ultimo = noLeidos[noLeidos.length - 1]
        const autor = String(ultimo.autor || '').toLowerCase()
        try { await cargarJugador(autor) } catch (e) { /* nada */ }
        const titulo = String(info?.titulo || 'Partida')
        let rutaBase = String(info?.ruta || `/partida/${partidaId}`)
        // La ruta guardada en el índice de chats puede estar obsoleta si la
        // partida cambió de pública a privada o al contrario: se corrige.
        try {
          const publica = await leerPartidaPublica(partidaId)
          if (publica) {
            const correcta = `/partida/${partidaId}`
            if (rutaBase !== correcta) {
              rutaBase = correcta
              registrarChatMio(partidaId, { titulo: publica.titulo || titulo, anfitrion: publica.autor || anfitrion, ruta: correcta }).catch(() => {})
            }
          } else if (rutaBase.startsWith('/partida/')) {
            let correcta = ''
            try {
              const mod = await import('./privadas.js')
              const priv = mod.privadas?.find((x) => String(x.id) === String(partidaId))
              if (priv) correcta = mod.rutaPrivada(partidaId, priv.anfitrion || priv.autor || anfitrion)
            } catch (e) { /* sin lista privada */ }
            if (!correcta) {
              const [u, h] = anfitrion.split('@')
              if (u && h) correcta = `/privada/${h}/${u}/${partidaId}`
            }
            if (correcta && rutaBase !== correcta) {
              rutaBase = correcta
              registrarChatMio(partidaId, { titulo, anfitrion, ruta: correcta }).catch(() => {})
            }
          }
        } catch (e) { /* se conserva la ruta guardada */ }
        const ruta = `${rutaBase}${rutaBase.includes('?') ? '&' : '?'}chat=1&mensaje=${encodeURIComponent(String(ultimo.id || ultimo.enviado || ''))}`
        const entrada = {
          tipo: 'chat',
          clave: `chat:${partidaId}`,
          partidaId,
          titulo,
          autor,
          nombre: jugadorDe(autor)?.nombre || autor.split('@')[0],
          texto: String(ultimo.texto || ''),
          enviado: String(ultimo.enviado || ''),
          noLeidos: noLeidos.length,
          ruta,
        }
        listaChats.push(entrada)
        registrarHistorial(entrada)
        if (entrada.enviado >= limite) {
          notificarNavegador(`chat:${partidaId}:${ultimo.id || entrada.enviado}`, t('avisosMensajeEnChat', { nombre: entrada.nombre, titulo }), entrada.texto || t('Nuevo mensaje en el chat.'), ruta, 'chat')
        }
      } catch (e) { /* chat no disponible */ }
    }
    // ---- Grupos: te añaden a uno o hay mensajes nuevos ----
    const listaGrupos = []
    try {
      const todosGrupos = await listarTodosGrupos()
      const conocidos = leerMapa('gruposConocidos')
      const leidoGrupo = leerMapa('leidoGrupo')
      const vistos = leerMapa('vistos')
      let conocidosCambio = false
      const misGrupos = todosGrupos.filter((d) => (d.miembros || []).includes(mi))
      for (const doc of todosGrupos) {
        const gid = String(doc && doc.id ? doc.id : '')
        if (!gid) continue
        const creador = String(doc.creador || '').toLowerCase()
        const titulo = String(doc.nombre || t('Grupo'))
        const clavInv = `grupo-invitacion:${gid}`
        const invitacion = (doc.invitaciones || []).find((i) => i.para === mi)
        if (!(doc.miembros || []).includes(mi) && invitacion && !vistos[clavInv]) {
          const de = String(invitacion.de || creador || '').toLowerCase()
          try { if (de) await cargarJugador(de) } catch (e) { /* nada */ }
          const nombre = de ? (jugadorDe(de)?.nombre || de.split('@')[0]) : t('Alguien')
          const entrada = {
            tipo: 'grupo-invitacion',
            clave: clavInv,
            otro: gid,
            titulo,
            nombre,
            texto: String(doc.descripcion || t('Te ha invitado a un grupo.')),
            enviado: String(invitacion.fecha || doc.creado || ''),
            noLeidos: 1,
            ruta: `/grupo/${gid}`,
          }
          listaGrupos.push(entrada)
          registrarHistorial(entrada)
          notificarNavegador(clavInv, t('avisosTituloInvitacionGrupo'), `${nombre}: ${titulo}`, entrada.ruta, 'grupo')
        }
        if (!(doc.miembros || []).includes(mi)) continue
        const claveAlta = `grupo-alta:${gid}`
        if (!conocidos[gid]) {
          conocidos[gid] = true
          conocidosCambio = true
          // Solo avisa de alta si el grupo es reciente y no lo creé yo.
          if (creador && creador !== mi && String(doc.creado || '') >= limite && !vistos[claveAlta]) {
            try { await cargarJugador(creador) } catch (e) { /* nada */ }
            const nombre = jugadorDe(creador)?.nombre || creador.split('@')[0]
            const entrada = {
              tipo: 'grupo-alta',
              clave: claveAlta,
              otro: gid,
              titulo,
              nombre,
              texto: t('Te ha añadido al grupo.'),
              enviado: String(doc.creado || new Date().toISOString()),
              noLeidos: 1,
              ruta: `/grupo/${gid}`,
            }
            listaGrupos.push(entrada)
            registrarHistorial(entrada)
            notificarNavegador(claveAlta, t('avisosTituloGrupo'), `${nombre}: ${titulo}`, entrada.ruta, 'grupo')
          }
        }
        let mensajes = []
        try { mensajes = await cargarMensajesGrupo(gid, doc) } catch (e) { mensajes = [] }
        const ajenos = mensajes.filter((m) => String(m.autor || '').toLowerCase() !== mi)
        const desde = leidoGrupo[gid] || limite
        const noLeidos = ajenos.filter((m) => String(m.enviado || '') > desde)
        if (!noLeidos.length) continue
        const ultimo = noLeidos[noLeidos.length - 1]
        const autor = String(ultimo.autor || '').toLowerCase()
        try { await cargarJugador(autor) } catch (e) { /* nada */ }
        const nombre = jugadorDe(autor)?.nombre || autor.split('@')[0]
        const esInvitacion = ultimo.tipo === 'invitacion-partida' && ultimo.invitacion
        const esSistema = ultimo.tipo === 'sistema' && ultimo.sistema
        const textoUltimo = esSistema
          ? textoSistemaGrupo(ultimo.sistema, (d) => jugadorDe(d)?.nombre || String(d).split('@')[0])
          : String(ultimo.texto || '')
        const entrada = {
          tipo: 'grupo',
          clave: `grupo:${gid}`,
          otro: gid,
          titulo,
          nombre,
          texto: textoUltimo,
          enviado: String(ultimo.enviado || ''),
          noLeidos: noLeidos.length,
          ruta: `/grupo/${gid}`,
        }
        listaGrupos.push(entrada)
        registrarHistorial(entrada)
        if (entrada.enviado >= limite) {
          notificarNavegador(
            `grupo:${gid}:${ultimo.id || entrada.enviado}`,
            esInvitacion
              ? t('avisosTituloInvitacionPartidaGrupo', { nombre, titulo })
              : t('avisosMensajeEnGrupo', { nombre, titulo }),
            esInvitacion
              ? String(ultimo.invitacion.titulo || entrada.texto)
              : (esSistema ? textoUltimo : `${nombre}: ${entrada.texto}`),
            entrada.ruta,
            'grupo'
          )
        }
      }
      if (conocidosCambio) guardarMapa('gruposConocidos', conocidos)
    } catch (e) { /* sin grupos */ }

    // Invitaciones pendientes dirigidas a mí: se descifran en cargarInvitaciones
    // (el aviso solo se anuncia con el contenido ya verificado y descifrado).
    try {
      const carpetaInv = `public/playgamic/invitaciones/${claveUsuario(mi)}`
      const itemsInv = await listar('servidor', carpetaInv)
      if (Object.keys(itemsInv || {}).some((n) => n.endsWith('.json'))) {
        const mod = await import('./privadas.js')
        await mod.cargarInvitaciones()
      }
    } catch (e) { /* sin invitaciones */ }

    await revisarEventos(mi)
    if (gen !== generacionAvisos) return
    avisos.dm = dm.sort((a, b) => String(b.enviado).localeCompare(String(a.enviado)))
    avisos.chats = listaChats.sort((a, b) => String(b.enviado).localeCompare(String(a.enviado)))
    avisos.grupos = listaGrupos.sort((a, b) => String(b.enviado).localeCompare(String(a.enviado)))
    avisos.ultimaRevision = new Date().toISOString()
    avisos.permiso = (typeof Notification !== 'undefined' ? Notification.permission : 'no')
    recalcular()
  } catch (e) {
    /* sin red o sin sesión */
  } finally {
    if (gen === generacionAvisos) avisos.revisando = false
  }
}

let iniciado = false
let temporizador = null

export function iniciarAvisos() {
  if (iniciado) return
  iniciado = true
  cargarHistorialAvisos()
  avisos.permiso = (typeof Notification !== 'undefined' ? Notification.permission : 'no')
  revisarAvisos()
  temporizador = setInterval(() => {
    revisarAvisos()
  }, 6000)
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') revisarAvisos()
  })
  window.addEventListener('focus', () => revisarAvisos())
  window.addEventListener('online', () => revisarAvisos())
}

export function detenerAvisos() {
  if (temporizador) clearInterval(temporizador)
  temporizador = null
  iniciado = false
}
