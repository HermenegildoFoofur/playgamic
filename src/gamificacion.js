import { reactive } from 'vue'
import { rs, listar, leerJson, SERVIDOR_POR_DEFECTO } from './rs.js'
import { listarPublico } from './publico.js'
import { listarJugadasDe, claveJugador } from './jugadas.js'
import { t } from './i18n.js'
import { leerSiguiendo, leerSeguidores } from './siguiendo.js'
import { listarTodosGrupos } from './grupos.js'

// Catálogo de logros. Cada uno se calcula con una métrica de las estadísticas.
export const LOGROS = [
  { id: 'primera-sesion', nombre: 'Primera sesión', descripcion: 'Registra tu primera sesión de juego.', metrica: 'sesiones', meta: 1, icono: 'libro', color: 'bronce' },
  { id: 'cronista', nombre: 'Cronista', descripcion: 'Registra 5 sesiones de juego.', metrica: 'sesiones', meta: 5, icono: 'libro', color: 'plata' },
  { id: 'archivero', nombre: 'Archivero', descripcion: 'Registra 20 sesiones de juego.', metrica: 'sesiones', meta: 20, icono: 'libro', color: 'oro' },
  { id: 'primera-partida', nombre: 'Primera partida', descripcion: 'Juega tu primera partida.', metrica: 'jugadas', meta: 1, icono: 'dado', color: 'bronce' },
  { id: 'veterano', nombre: 'Veterano', descripcion: 'Juega 10 partidas.', metrica: 'jugadas', meta: 10, icono: 'dado', color: 'plata' },
  { id: 'leyenda', nombre: 'Leyenda', descripcion: 'Juega 50 partidas.', metrica: 'jugadas', meta: 50, icono: 'dado', color: 'oro' },
  { id: 'primera-victoria', nombre: 'Primera victoria', descripcion: 'Gana tu primera partida.', metrica: 'ganadas', meta: 1, icono: 'trofeo', color: 'bronce' },
  { id: 'ganador', nombre: 'Ganador', descripcion: 'Gana 5 partidas.', metrica: 'ganadas', meta: 5, icono: 'trofeo', color: 'plata' },
  { id: 'campeon', nombre: 'Campeón', descripcion: 'Gana 25 partidas.', metrica: 'ganadas', meta: 25, icono: 'corona', color: 'oro' },
  { id: 'buen-perdedor', nombre: 'Buen perdedor', descripcion: 'Pierde 5 partidas.', metrica: 'perdidas', meta: 5, icono: 'corazon', color: 'bronce' },
  { id: 'creador', nombre: 'Creador', descripcion: 'Crea tu primera partida.', metrica: 'creadas', meta: 1, icono: 'meeple', color: 'bronce' },
  { id: 'organizador', nombre: 'Organizador', descripcion: 'Crea 5 partidas.', metrica: 'creadas', meta: 5, icono: 'meeple', color: 'plata' },
  { id: 'fiel', nombre: 'Fiel a un juego', descripcion: 'Juega 5 veces al mismo juego.', metrica: 'maxJuego', meta: 5, icono: 'estrella', color: 'plata' },
  { id: 'especialista', nombre: 'Especialista', descripcion: 'Juega 10 veces al mismo juego.', metrica: 'maxJuego', meta: 10, icono: 'estrella', color: 'oro' },
  { id: 'en-equipo', nombre: 'En equipo', descripcion: 'Gana una partida cooperativa.', metrica: 'coopGanadas', meta: 1, icono: 'escudo', color: 'bronce' },
  { id: 'primer-amigo', nombre: 'Primer amigo', descripcion: 'Ten una amistad mutua.', metrica: 'amigos', meta: 1, icono: 'amigos', color: 'bronce' },
  { id: 'buena-compania', nombre: 'Buena compañía', descripcion: 'Ten 5 amistades mutuas.', metrica: 'amigos', meta: 5, icono: 'amigos', color: 'plata' },
  { id: 'circulo-de-amigos', nombre: 'Círculo de amigos', descripcion: 'Ten 15 amistades mutuas.', metrica: 'amigos', meta: 15, icono: 'amigos', color: 'oro' },
  { id: 'primer-grupo', nombre: 'Primer grupo', descripcion: 'Pertenece a un grupo.', metrica: 'grupos', meta: 1, icono: 'grupo', color: 'bronce' },
  { id: 'compa-grupo', nombre: 'Compañero de grupo', descripcion: 'Pertenece a 3 grupos.', metrica: 'grupos', meta: 3, icono: 'grupo', color: 'plata' },
  { id: 'alma-de-grupo', nombre: 'Alma de grupo', descripcion: 'Pertenece a 5 grupos.', metrica: 'grupos', meta: 5, icono: 'grupo', color: 'oro' },
  { id: 'primeras-palabras', nombre: 'Primeras palabras', descripcion: 'Envía tu primer mensaje de chat.', metrica: 'mensajes', meta: 1, icono: 'chat', color: 'bronce' },
  { id: 'conversador', nombre: 'Conversador', descripcion: 'Envía 25 mensajes de chat.', metrica: 'mensajes', meta: 25, icono: 'chat', color: 'plata' },
  { id: 'gran-comunicador', nombre: 'Gran comunicador', descripcion: 'Envía 100 mensajes de chat.', metrica: 'mensajes', meta: 100, icono: 'chat', color: 'oro' },
]

export const TOTAL_LOGROS = LOGROS.length

export function calcularEstadisticas(direccion, sesiones = [], creadas = 0, social = {}) {
  const d = String(direccion || '').trim().toLowerCase()
  const clave = `u:${d}`
  let jugadas = 0
  let ganadas = 0
  let perdidas = 0
  let coopGanadas = 0
  const juegosMap = new Map()
  function addJuego(nombre, gana) {
    const n = String(nombre || '').trim() || t('Partida')
    if (!juegosMap.has(n)) juegosMap.set(n, { nombre: n, jugadas: 0, ganadas: 0, perdidas: 0 })
    const g = juegosMap.get(n)
    g.jugadas += 1
    if (gana === true) g.ganadas += 1
    else if (gana === false) g.perdidas += 1
  }
  for (const sesion of sesiones || []) {
    const enSesion = (sesion.jugadores || []).some((j) => claveJugador(j) === clave)
    const rondas = Array.isArray(sesion.rondas) ? sesion.rondas : []
    if (!rondas.length) {
      if (!enSesion) continue
      for (const juego of sesion.juegos || []) {
        jugadas += 1
        addJuego(juego?.nombre, null)
      }
      continue
    }
    for (const r of rondas) {
      if (!(r.incluidos || []).includes(clave)) continue
      jugadas += 1
      let gana = null
      if (r.cooperativo) {
        if (r.resultadoCoop === 'ganan') { gana = true; coopGanadas += 1 }
        else if (r.resultadoCoop === 'pierden') gana = false
      } else {
        const valor = r.resultados?.[clave]?.gana
        gana = typeof valor === 'boolean' ? valor : null
      }
      if (gana === true) ganadas += 1
      else if (gana === false) perdidas += 1
      addJuego(r.juego?.nombre, gana)
    }
  }
  const juegos = [...juegosMap.values()].sort((a, b) => b.jugadas - a.jugadas || b.ganadas - a.ganadas || a.nombre.localeCompare(b.nombre))
  const maxJuego = juegos.length ? juegos[0].jugadas : 0
  return {
    direccion: d,
    sesiones: (sesiones || []).length,
    creadas: Number(creadas) || 0,
    jugadas,
    ganadas,
    perdidas,
    coopGanadas,
    maxJuego,
    juegos,
    juegosMasJugados: juegos.slice(0, 5),
    amigos: Number(social.amigos) || 0,
    grupos: Number(social.grupos) || 0,
    mensajes: Number(social.mensajes) || 0,
  }
}

export function evaluarLogros(stats) {
  const s = stats || {}
  const valorDe = (l) => {
    if (l.metrica === 'maxJuego') return Number(s.maxJuego) || 0
    return Number(s[l.metrica]) || 0
  }
  return LOGROS.map((l) => {
    const valor = valorDe(l)
    const progreso = Math.min(valor, l.meta)
    return {
      ...l,
      valor,
      progreso,
      falta: Math.max(0, l.meta - valor),
      conseguido: valor >= l.meta,
    }
  })
}

export const PUNTOS_POR_LOGRO = 10
export const PUNTOS_POR_SESION = 5
export const PUNTOS_POR_PARTIDA = 2
export const PUNTOS_POR_CREADA = 1

export function puntosDeLogros(logros) {
  return (logros || []).reduce((n, l) => n + (l.conseguido ? PUNTOS_POR_LOGRO : 0), 0)
}

export function puntosActividad(stats) {
  const s = stats || {}
  return (Number(s.sesiones) || 0) * PUNTOS_POR_SESION
    + (Number(s.jugadas) || 0) * PUNTOS_POR_PARTIDA
    + (Number(s.creadas) || 0) * PUNTOS_POR_CREADA
}

export function puntosTotales(stats, logros) {
  return puntosActividad(stats) + puntosDeLogros(logros)
}

// Resumen de puntos de la persona conectada, compartido con la cabecera.
export const misPuntos = reactive({ direccion: '', valor: 0, cargado: false, cargando: false })
let pidiendoMisPuntos = null

export async function refrescarMisPuntos() {
  const mi = String(rs.almacenes.usuario?.direccion || '').trim().toLowerCase()
  if (!mi) return 0
  if (pidiendoMisPuntos && misPuntos.direccion === mi) return pidiendoMisPuntos
  misPuntos.direccion = mi
  misPuntos.cargando = true
  pidiendoMisPuntos = (async () => {
    try {
      const stats = await cargarEstadisticasDe(mi)
      const valor = puntosTotales(stats, stats.logros || [])
      if (misPuntos.direccion === mi) {
        misPuntos.valor = valor
        misPuntos.cargado = true
      }
      return valor
    } catch (e) {
      if (misPuntos.direccion === mi && !misPuntos.cargado) {
        misPuntos.valor = 0
        misPuntos.cargado = true
      }
      return misPuntos.valor
    } finally {
      misPuntos.cargando = false
      pidiendoMisPuntos = null
    }
  })()
  return pidiendoMisPuntos
}

function limitar(concurrencia, tareas) {
  const resultados = new Array(tareas.length)
  let siguiente = 0
  async function trabajador() {
    while (siguiente < tareas.length) {
      const i = siguiente++
      try { resultados[i] = await tareas[i]() } catch (e) { resultados[i] = null }
    }
  }
  return Promise.all(Array.from({ length: Math.min(concurrencia, tareas.length || 1) }, trabajador)).then(() => resultados)
}

const almacenIndice = () => String(rs.almacenes.servidor?.direccion || SERVIDOR_POR_DEFECTO).toLowerCase()
let cacheMensajesSocial = { at: 0, porAutor: new Map() }

async function contarMensajesGlobales() {
  if (Date.now() - cacheMensajesSocial.at < 60000 && cacheMensajesSocial.porAutor.size) return cacheMensajesSocial.porAutor
  const porAutor = new Map()
  const sumar = (a) => {
    const d = String(a || '').toLowerCase()
    if (!d) return
    porAutor.set(d, (porAutor.get(d) || 0) + 1)
  }
  try {
    const raiz = await listarPublico(almacenIndice(), 'public/playgamic/chats')
    for (const claveCarpeta of Object.keys(raiz || {})) {
      const id = String(claveCarpeta).replace(/\/+$/, '')
      if (!id) continue
      let epocas = {}
      try { epocas = await listarPublico(almacenIndice(), `public/playgamic/chats/${id}/mensajes`) } catch (e) { epocas = {} }
      for (const claveEpoca of Object.keys(epocas || {})) {
        const ep = String(claveEpoca).replace(/\/+$/, '')
        if (!ep) continue
        let items = {}
        try { items = await listarPublico(almacenIndice(), `public/playgamic/chats/${id}/mensajes/${ep}`) } catch (e) { items = {} }
        for (const nombre of Object.keys(items || {})) {
          if (!nombre.endsWith('.json')) continue
          try {
            const doc = await leerPublicoJson(almacenIndice(), `public/playgamic/chats/${id}/mensajes/${ep}/${nombre}`)
            if (doc) sumar(doc.autor)
          } catch (e) { /* mensaje ilegible */ }
        }
      }
    }
  } catch (e) { /* sin chats */ }
  try {
    const grupos = await listarTodosGrupos()
    for (const g of grupos) {
      let items = {}
      try { items = await listarPublico(almacenIndice(), `public/playgamic/grupos/${g.id}/mensajes`) } catch (e) { items = {} }
      for (const nombre of Object.keys(items || {})) {
        if (!nombre.endsWith('.json')) continue
        try {
          const doc = await leerPublicoJson(almacenIndice(), `public/playgamic/grupos/${g.id}/mensajes/${nombre}`)
          if (doc) sumar(doc.autor)
        } catch (e) { /* mensaje ilegible */ }
      }
    }
  } catch (e) { /* sin grupos */ }
  cacheMensajesSocial = { at: Date.now(), porAutor }
  return porAutor
}

async function contarMensajesDM(d) {
  let total = 0
  try {
    const carpetas = await listarPublico(d, 'public/playgamic/mensajes')
    for (const clave of Object.keys(carpetas || {})) {
      const carpeta = String(clave).replace(/\/+$/, '')
      if (!carpeta) continue
      try {
        const items = await listarPublico(d, `public/playgamic/mensajes/${carpeta}`)
        total += Object.keys(items || {}).filter((n) => n.endsWith('.json')).length
      } catch (e) { /* carpeta ilegible */ }
    }
  } catch (e) { /* sin mensajes directos */ }
  return total
}

async function cargarMetricasSociales(d, opciones = {}) {
  let amigos = 0
  try {
    const [sig, seg] = await Promise.all([
      leerSiguiendo(d).catch(() => []),
      leerSeguidores(d).catch(() => []),
    ])
    const sigSet = new Set(sig.map((x) => String(x.direccion || '').toLowerCase()))
    const mutuos = new Set(seg.map((x) => String(x.direccion || '').toLowerCase()).filter((x) => x && sigSet.has(x)))
    amigos = mutuos.size
  } catch (e) { amigos = 0 }
  let grupos = 0
  try {
    const todos = opciones.todosGrupos || await listarTodosGrupos()
    grupos = (todos || []).filter((g) => (g.miembros || []).map((x) => String(x).toLowerCase()).includes(d)).length
  } catch (e) { grupos = 0 }
  let mensajes = 0
  try {
    const porAutor = opciones.porAutor || await contarMensajesGlobales()
    mensajes = (porAutor.get(d) || 0) + await contarMensajesDM(d)
  } catch (e) { mensajes = 0 }
  return { amigos, grupos, mensajes }
}

export async function cargarEstadisticasDe(direccion, opciones = {}) {
  const d = String(direccion || '').trim().toLowerCase()
  if (!d) return calcularEstadisticas(d)
  const [sesiones, publicas, social] = await Promise.all([
    listarJugadasDe(d).catch(() => []),
    listarPublico(d, 'public/playgamic/partidas').catch(() => ({})),
    cargarMetricasSociales(d, opciones),
  ])
  const creadas = Object.keys(publicas || {}).filter((k) => k.endsWith('.json')).length
  const stats = calcularEstadisticas(d, sesiones, creadas, social)
  return { ...stats, logros: evaluarLogros(stats) }
}

async function direccionesRegistradas() {
  const set = new Set()
  const mi = String(rs.almacenes.usuario?.direccion || '').trim().toLowerCase()
  if (mi) set.add(mi)
  try {
    const items = await listar('servidor', 'playgamic/usuarios')
    for (const nombre of Object.keys(items || {})) {
      if (!nombre.endsWith('.json')) continue
      try {
        const { documento } = await leerJson('servidor', `playgamic/usuarios/${nombre}`)
        const d = String(documento?.direccion || '').trim().toLowerCase()
        if (d && d.includes('@')) set.add(d)
      } catch (e) { /* usuario ilegible */ }
    }
  } catch (e) { /* sin índice de usuarios */ }
  return [...set]
}

export async function cargarRankingLogros() {
  const direcciones = await direccionesRegistradas()
  let todosGrupos = []
  try { todosGrupos = await listarTodosGrupos() } catch (e) { todosGrupos = [] }
  let porAutor = new Map()
  try { porAutor = await contarMensajesGlobales() } catch (e) { porAutor = new Map() }
  const opciones = { todosGrupos, porAutor }
  const tareas = direcciones.map((d) => async () => {
    const stats = await cargarEstadisticasDe(d, opciones)
    const logros = stats.logros || evaluarLogros(stats)
    const conseguidos = logros.filter((l) => l.conseguido).length
    return {
      direccion: d,
      stats,
      logros,
      conseguidos,
      puntos: puntosTotales(stats, logros),
    }
  })
  const res = await limitar(4, tareas)
  const lista = res.filter(Boolean)
  lista.sort((a, b) => b.puntos - a.puntos || b.conseguidos - a.conseguidos || b.stats.jugadas - a.stats.jugadas || a.direccion.localeCompare(b.direccion))
  return lista
}
