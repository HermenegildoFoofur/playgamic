import { reactive } from 'vue'
import { rs, listar, leerJson } from './rs.js'
import { listarPublico } from './publico.js'
import { listarJugadasDe, claveJugador } from './jugadas.js'
import { t } from './i18n.js'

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
]

export const TOTAL_LOGROS = LOGROS.length

export function calcularEstadisticas(direccion, sesiones = [], creadas = 0) {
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

export async function cargarEstadisticasDe(direccion) {
  const d = String(direccion || '').trim().toLowerCase()
  if (!d) return calcularEstadisticas(d)
  const [sesiones, publicas] = await Promise.all([
    listarJugadasDe(d).catch(() => []),
    listarPublico(d, 'public/playgamic/partidas').catch(() => ({})),
  ])
  const creadas = Object.keys(publicas || {}).filter((k) => k.endsWith('.json')).length
  const stats = calcularEstadisticas(d, sesiones, creadas)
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
  const tareas = direcciones.map((d) => async () => {
    const stats = await cargarEstadisticasDe(d)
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
