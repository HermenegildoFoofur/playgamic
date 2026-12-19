import { partidas, normalizar, cargarPartidasDeJugador, cargarApuntes, participantesDe } from './partidas.js'
import { privadas, cargarPrivadas, rutaPrivada } from './privadas.js'
import { configurado, rs } from './rs.js'
import { cargarJugador } from './jugadores.js'

function fechaLocal(d) {
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const dia = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${dia}`
}

function clavePartida(p) {
  return `${p?.fecha || '9999-99-99'}T${p?.hora || ''}`
}

export function ordenarPartidasJugador(lista) {
  const hoy = fechaLocal(new Date())
  const futuras = lista
    .filter((p) => !p.fecha || p.fecha >= hoy)
    .sort((a, b) => clavePartida(a).localeCompare(clavePartida(b)))
  const pasadas = lista
    .filter((p) => p.fecha && p.fecha < hoy)
    .sort((a, b) => clavePartida(b).localeCompare(clavePartida(a)))
  return [...futuras, ...pasadas]
}

export async function cargarPartidasDeUsuario(direccion) {
  const d = String(direccion || '').trim().toLowerCase()
  if (!d) return []
  if (configurado()) {
    try { await cargarPrivadas() } catch (e) { /* sin privadas */ }
  }
  const mapa = new Map()
  try {
    for (const p of await cargarPartidasDeJugador(d)) mapa.set(p.id, { ...p, privada: false })
  } catch (e) { /* sin públicas */ }
  for (const p of partidas) {
    if (String(p?.autor || '').toLowerCase() === d) {
      mapa.set(p.id, { ...normalizar(p), privada: false })
    }
  }
  // Las privadas solo están en `privadas` si quien mira tiene acceso a ellas.
  if (configurado() && String(rs.almacenes.usuario?.direccion || '').toLowerCase() !== '') {
    for (const p of privadas) {
      const autor = String(p?.autor || p?.anfitrion || '').toLowerCase()
      if (autor !== d) continue
      mapa.set(p.id, {
        ...normalizar(p),
        privada: true,
        anfitrion: String(p.anfitrion || autor).toLowerCase(),
      })
    }
  }
  return ordenarPartidasJugador([...mapa.values()])
}

export function rutaPartidaDeJugador(p) {
  if (p?.privada) return rutaPrivada(p.id, p.anfitrion || p.autor || '')
  return `/partida/${p.id}`
}

export function rutaPartidasDeJugador(direccion) {
  const d = String(direccion || '').trim().toLowerCase()
  const [usuario, ...resto] = d.split('@')
  const host = resto.join('@')
  if (!usuario || !host) return '/'
  return `/jugador/${encodeURIComponent(host)}/${encodeURIComponent(usuario)}/partidas`
}

// Personas apuntadas (y avatares cargados) para las tarjetas de partidas.
export async function cargarParticipantesDePartidas(lista) {
  const mapa = {}
  await Promise.all((lista || []).map(async (p) => {
    try {
      const apuntes = await cargarApuntes(p.id)
      const direcciones = participantesDe(p, apuntes)
      mapa[p.id] = direcciones
      await Promise.all(direcciones.map((d) => cargarJugador(d).catch(() => {})))
    } catch (e) {
      mapa[p.id] = participantesDe(p, [])
    }
  }))
  return mapa
}
