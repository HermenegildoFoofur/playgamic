import { reactive } from 'vue'
import { rs } from './rs.js'
import { leerPublicoJson, listarPublico } from './publico.js'
import { claveUsuario, leerPartidaPublica } from './partidas.js'
import { cargarConversacion } from './mensajes.js'
import { cargarJugador, jugadorDe, rutaMensaje } from './jugadores.js'
import {
  misClavesChat, cargarMensajesChat, sincronizarClavesChat, pedirClavesChat,
  recogerBienvenidaChat, leerChatsMios, registrarChatMio,
} from './chats.js'

export const avisos = reactive({
  dm: [],
  chats: [],
  total: 0,
  permiso: (typeof Notification !== 'undefined' ? Notification.permission : 'no'),
  revisando: false,
  ultimaRevision: '',
})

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

function recalcular() {
  const total = [...avisos.dm, ...avisos.chats].reduce((n, a) => n + (Number(a.noLeidos) || 0), 0)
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
}

export async function pedirPermisoNotificaciones() {
  if (typeof Notification === 'undefined') {
    avisos.permiso = 'no'
    return
  }
  try {
    const p = await Notification.requestPermission()
    avisos.permiso = p
  } catch (e) {
    avisos.permiso = Notification.permission
  }
}

export function irARuta(ruta) {
  try {
    window.dispatchEvent(new CustomEvent('playgamic:ir', { detail: { ruta } }))
  } catch (e) {
    window.location.assign(`${import.meta.env.BASE_URL}${String(ruta || '').replace(/^\//, '')}`)
  }
}

function notificarNavegador(clave, titulo, cuerpo, ruta) {
  if (typeof Notification === 'undefined' || Notification.permission !== 'granted') return
  const notificados = leerMapa('notificados')
  if (notificados[clave]) return
  notificados[clave] = Date.now()
  const claves = Object.keys(notificados)
  if (claves.length > 120) {
    claves.sort((a, b) => notificados[a] - notificados[b]).slice(0, claves.length - 100).forEach((k) => delete notificados[k])
  }
  guardarMapa('notificados', notificados)
  try {
    const base = import.meta.env.BASE_URL || '/'
    const n = new Notification(titulo, { body: cuerpo, icon: `${base}icono-192.png`, tag: clave })
    n.onclick = () => {
      try { window.focus() } catch (e) { /* nada */ }
      irARuta(ruta)
      try { n.close() } catch (e) { /* nada */ }
    }
  } catch (e) { /* sin permiso o entorno sin Notification */ }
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

export async function revisarAvisos() {
  if (avisos.revisando) return
  const mi = miDireccion()
  if (!mi || !rs.almacenes.usuario?.token || !rs.almacenes.servidor?.token) {
; return }
  avisos.revisando = true
  try {
    const contactos = leerMapa('contactos')
    const leidoDM = leerMapa('leidoDM')
    const leidoChat = leerMapa('leidoChat')

    // ---- Mensajes directos ----
    const candidatos = new Set(Object.keys(contactos).filter((d) => d && d !== mi))
    const punteros = await listarPublico(almacenIndice(), `public/playgamic/avisos/${claveUsuario(mi)}`)
    for (const nombre of Object.keys(punteros)) {
      if (!nombre.endsWith('.json')) continue
      try {
        const doc = await leerPublicoJson(almacenIndice(), `public/playgamic/avisos/${claveUsuario(mi)}/${nombre}`)
        const de = String(doc?.de || '').toLowerCase()
        if (de && de !== mi) candidatos.add(de)
      } catch (e) { /* ilegible */ }
    }

    const dm = []
    const limite = hace24h()
    for (const otro of candidatos) {
      try {
        const mensajes = await cargarConversacion(otro)
        if (!mensajes.length) continue
        let contactoNuevo = false
        if (!contactos[otro]) { contactos[otro] = true; contactoNuevo = true }
        const desde = leidoDM[otro] || limite
        const noLeidos = mensajes.filter((m) => String(m.de || '').toLowerCase() !== mi && String(m.enviado || '') > desde)
        if (!noLeidos.length) continue
        const ultimo = noLeidos[noLeidos.length - 1]
        try { await cargarJugador(otro) } catch (e) { /* nada */ }
        const ruta = rutaMensaje(otro)
        const entrada = {
          tipo: 'dm',
          clave: `dm:${otro}`,
          otro,
          nombre: jugadorDe(otro)?.nombre || otro.split('@')[0],
          texto: String(ultimo.texto || ''),
          enviado: String(ultimo.enviado || ''),
          noLeidos: noLeidos.length,
          ruta,
        }
        dm.push(entrada)
        if (entrada.enviado >= limite) {
          notificarNavegador(`dm:${otro}:${entrada.enviado}`, `Nuevo mensaje de ${entrada.nombre}`, entrada.texto || 'Te ha escrito un mensaje.', ruta)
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
        const ajenos = mensajes.filter((m) => String(m.autor || '').toLowerCase() !== mi)
        const desde = leidoChat[partidaId] || limite
        const noLeidos = ajenos.filter((m) => String(m.enviado || '') > desde)
        if (!noLeidos.length) continue
        const ultimo = noLeidos[noLeidos.length - 1]
        const autor = String(ultimo.autor || '').toLowerCase()
        try { await cargarJugador(autor) } catch (e) { /* nada */ }
        const titulo = String(info?.titulo || 'Partida')
        const rutaBase = String(info?.ruta || `/partida/${partidaId}`)
        const ruta = `${rutaBase}${rutaBase.includes('?') ? '&' : '?'}chat=1`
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
        if (entrada.enviado >= limite) {
          notificarNavegador(`chat:${partidaId}:${ultimo.id || entrada.enviado}`, `${entrada.nombre} en ${titulo}`, entrada.texto || 'Nuevo mensaje en el chat.', ruta)
        }
      } catch (e) { /* chat no disponible */ }
    }
    avisos.dm = dm.sort((a, b) => String(b.enviado).localeCompare(String(a.enviado)))
    avisos.chats = listaChats.sort((a, b) => String(b.enviado).localeCompare(String(a.enviado)))
    avisos.ultimaRevision = new Date().toISOString()
    avisos.permiso = (typeof Notification !== 'undefined' ? Notification.permission : 'no')
    recalcular()
  } catch (e) {
    /* sin red o sin sesión */
  } finally {
    avisos.revisando = false
  }
}

let iniciado = false
let temporizador = null

export function iniciarAvisos() {
  if (iniciado) return
  iniciado = true
  avisos.permiso = (typeof Notification !== 'undefined' ? Notification.permission : 'no')
  revisarAvisos()
  temporizador = setInterval(() => {
    if (document.visibilityState === 'visible') revisarAvisos()
  }, 10000)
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
