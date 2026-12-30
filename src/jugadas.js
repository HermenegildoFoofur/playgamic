import { rs, listar, leerJson, escribirJson, borrar } from './rs.js'
import { leerPublicoJson, listarPublico } from './publico.js'
import { t } from './i18n.js'
import {
  esFondoPerfilValido, esDibujoPartidaValido,
  FONDO_PERFIL_DEFECTO, DIBUJO_PARTIDA_DEFECTO,
} from './avatares.js'

// Historial de partidas jugadas: cada persona guarda sus registros en la parte
// pública de su almacén para que se puedan ver en su perfil sin cuenta.
export const CARPETA_JUGADAS = 'public/playgamic/jugadas'

export function nuevoIdJugada() {
  return `j-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`
}

export function claveJugador(j) {
  if (!j) return ''
  if (j.tipo === 'usuario' && j.direccion) return `u:${String(j.direccion).trim().toLowerCase()}`
  if (j.tipo === 'externo' && j.nombre) return `e:${String(j.nombre).trim().toLowerCase()}`
  return ''
}

export function nuevoIdRonda() {
  return `r-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`
}

export function normalizarJugada(doc, autor = '') {
  const juegos = Array.isArray(doc?.juegos)
    ? doc.juegos.filter((j) => j && typeof j.nombre === 'string' && j.nombre.trim()).map((j) => ({
        id: Number.isFinite(Number(j.id)) ? Number(j.id) : 0,
        nombre: String(j.nombre).trim(),
      }))
    : []
  const jugadores = Array.isArray(doc?.jugadores)
    ? doc.jugadores.map((j) => {
        if (j && j.tipo === 'usuario' && j.direccion) {
          return { tipo: 'usuario', direccion: String(j.direccion).trim().toLowerCase() }
        }
        if (j && j.tipo === 'externo' && j.nombre) {
          return { tipo: 'externo', nombre: String(j.nombre).trim() }
        }
        if (typeof j === 'string' && j.trim()) {
          const s = j.trim()
          return s.includes('@')
            ? { tipo: 'usuario', direccion: s.toLowerCase() }
            : { tipo: 'externo', nombre: s }
        }
        return null
      }).filter(Boolean)
    : []
  const claves = new Set(jugadores.map((j) => claveJugador(j)).filter(Boolean))
  const rondas = Array.isArray(doc?.rondas)
    ? doc.rondas.map((r, i) => {
        const juegoDoc = r && typeof r.juego === 'object' ? r.juego : {}
        const juego = {
          id: Number.isFinite(Number(juegoDoc.id)) ? Number(juegoDoc.id) : 0,
          nombre: String(juegoDoc.nombre || r?.juegoNombre || '').trim(),
        }
        const incluidos = Array.isArray(r?.incluidos)
          ? r.incluidos.map(String).filter((k) => claves.has(k))
          : [...claves]
        const resultados = {}
        if (r && r.resultados && typeof r.resultados === 'object') {
          for (const [k, v] of Object.entries(r.resultados)) {
            if (!claves.has(k)) continue
            resultados[k] = {
              gana: typeof v?.gana === 'boolean' ? v.gana : null,
              puntos: String(v?.puntos ?? ''),
            }
          }
        }
        for (const k of incluidos) if (!resultados[k]) resultados[k] = { gana: null, puntos: '' }
        return {
          id: String(r?.id || nuevoIdRonda()),
          juego,
          cooperativo: Boolean(r?.cooperativo),
          resultadoCoop: ['ganan', 'pierden'].includes(r?.resultadoCoop) ? r.resultadoCoop : '',
          incluidos,
          resultados,
          notas: String(r?.notas || ''),
        }
      })
    : []
  return {
    v: 1,
    id: String(doc?.id || ''),
    autor: String(doc?.autor || autor || '').trim().toLowerCase(),
    fecha: String(doc?.fecha || ''),
    lugar: String(doc?.lugar || ''),
    titulo: String(doc?.titulo || ''),
    juegos,
    jugadores,
    rondas,
    partidaId: String(doc?.partidaId || ''),
    notas: String(doc?.notas || ''),
    fondo: esFondoPerfilValido(doc?.fondo) ? String(doc.fondo) : FONDO_PERFIL_DEFECTO,
    fondoDibujo: esDibujoPartidaValido(doc?.fondoDibujo) ? String(doc.fondoDibujo) : DIBUJO_PARTIDA_DEFECTO,
    creada: String(doc?.creada || ''),
  }
}

export async function listarJugadasDe(direccion) {
  const d = String(direccion || '').trim().toLowerCase()
  if (!d) return []
  const items = await listarPublico(d, CARPETA_JUGADAS)
  const docs = []
  for (const nombre of Object.keys(items || {})) {
    if (!nombre.endsWith('.json')) continue
    try {
      const doc = await leerPublicoJson(d, `${CARPETA_JUGADAS}/${nombre}`)
      if (doc && typeof doc === 'object') {
        const jugada = normalizarJugada({ ...doc, id: doc.id || nombre.replace(/\.json$/, '') }, d)
        if (!jugada.autor) jugada.autor = d
        docs.push(jugada)
      }
    } catch (e) { /* registro ilegible */ }
  }
  docs.sort((a, b) => String(b.fecha || b.creada).localeCompare(String(a.fecha || a.creada)))
  return docs
}

function avisarCambioJugadas() {
  try { window.dispatchEvent(new CustomEvent('playgamic:datos')) } catch (e) { /* sin ventana */ }
}

function usuariosDeJugada(j) {
  return [...new Set((j?.jugadores || [])
    .filter((x) => x && x.tipo === 'usuario' && x.direccion)
    .map((x) => String(x.direccion).toLowerCase())
    .filter(Boolean))]
}

function camposCambiadosJugada(antes, despues) {
  if (!antes || !despues) return []
  const campos = []
  if (String(antes.titulo || '') !== String(despues.titulo || '')) campos.push('titulo')
  if (String(antes.fecha || '') !== String(despues.fecha || '')) campos.push('fecha')
  if (String(antes.lugar || '') !== String(despues.lugar || '')) campos.push('lugar')
  const juegosA = (antes.juegos || []).map((g) => `${g.id}:${g.nombre}`).join('|')
  const juegosB = (despues.juegos || []).map((g) => `${g.id}:${g.nombre}`).join('|')
  if (juegosA !== juegosB) campos.push('juegos')
  const jugaA = (antes.jugadores || []).map(claveJugador).join('|')
  const jugaB = (despues.jugadores || []).map(claveJugador).join('|')
  if (jugaA !== jugaB) campos.push('jugadores')
  if (String(antes.notas || '') !== String(despues.notas || '')) campos.push('notas')
  if (JSON.stringify(antes.rondas || []) !== JSON.stringify(despues.rondas || [])) campos.push('rondas')
  if (String(antes.fondo || '') !== String(despues.fondo || '') || String(antes.fondoDibujo || '') !== String(despues.fondoDibujo || '')) campos.push('fondo')
  return campos
}

async function avisarSesionChat(jugadaId, evento, sujeto = '', extra = {}) {
  if (!jugadaId) return
  try {
    const mod = await import('./chats.js')
    await mod.enviarMensajeSistemaChat(`sesion-${jugadaId}`, evento, sujeto, extra)
  } catch (e) { /* sin mensaje de sistema */ }
}

export async function guardarJugada(doc) {
  const mi = String(rs.almacenes.usuario?.direccion || '').trim().toLowerCase()
  if (!mi) throw new Error(t('Conecta tu almacén de usuario.'))
  const id = String(doc?.id || '').trim() || nuevoIdJugada()
  const jugada = normalizarJugada({
    ...doc,
    id,
    autor: mi,
    creada: doc?.creada || new Date().toISOString(),
  }, mi)
  if (!jugada.fecha) throw new Error(t('Escribe la fecha en la que jugaste.'))
  if (!jugada.lugar.trim()) throw new Error(t('Escribe dónde jugaste.'))
  if (!jugada.juegos.length) throw new Error(t('Añade al menos un juego.'))
  if (!jugada.jugadores.length) throw new Error(t('Añade al menos una persona que jugara.'))
  let anterior = null
  try { anterior = await leerJugadaDe(mi, jugada.id) } catch (e) { anterior = null }
  await escribirJson('usuario', `${CARPETA_JUGADAS}/${jugada.id}.json`, jugada)
  try {
    if (!anterior) {
      await avisarSesionChat(jugada.id, 'sesion-creada', mi)
    } else {
      const campos = camposCambiadosJugada(anterior, jugada)
      if (campos.length) await avisarSesionChat(jugada.id, 'sesion-editada', mi, { campos })
      const antes = new Set(usuariosDeJugada(anterior))
      const ahora = new Set(usuariosDeJugada(jugada))
      for (const d of ahora) if (!antes.has(d)) await avisarSesionChat(jugada.id, 'sesion-entrada', d)
      for (const d of antes) if (!ahora.has(d)) await avisarSesionChat(jugada.id, 'sesion-salida', d)
    }
  } catch (e) { /* sin mensajes de sistema */ }
  avisarCambioJugadas()
  return jugada
}

export async function borrarJugada(id) {
  const mi = String(rs.almacenes.usuario?.direccion || '').trim().toLowerCase()
  if (!mi || !id) return
  await borrar('usuario', `${CARPETA_JUGADAS}/${String(id)}.json`)
  avisarCambioJugadas()
}

export function rutaHistorialDeJugador(direccion) {
  const d = String(direccion || '').trim().toLowerCase()
  const [usuario, ...resto] = d.split('@')
  const host = resto.join('@')
  if (!usuario || !host) return '/'
  return `/jugador/${encodeURIComponent(host)}/${encodeURIComponent(usuario)}/historial`
}

export async function leerJugadaDe(direccion, id) {
  const d = String(direccion || '').trim().toLowerCase()
  const limpio = String(id || '').trim()
  if (!d || !limpio) return null
  const doc = await leerPublicoJson(d, `${CARPETA_JUGADAS}/${encodeURIComponent(limpio)}.json`)
  if (!doc || typeof doc !== 'object') return null
  const jugada = normalizarJugada({ ...doc, id: doc.id || limpio }, d)
  if (!jugada.autor) jugada.autor = d
  return jugada
}

export function rutaJugadaDeJugador(direccion, id) {
  const d = String(direccion || '').trim().toLowerCase()
  const [usuario, ...resto] = d.split('@')
  const host = resto.join('@')
  if (!usuario || !host || !id) return '/'
  return `/jugador/${encodeURIComponent(host)}/${encodeURIComponent(usuario)}/historial/${encodeURIComponent(id)}`
}
