import { rs, escribirJson, listar, leerJson } from './rs.js'
import { leerPublicoJson } from './publico.js'
import { cifrarParaConFirma } from './claves.js'

// Avisos cifrados que viajan por el indexador. Cada destinatario tiene su
// carpeta y solo puede abrirlos con su clave privada (ECDH + AES-GCM firmado).
const EVENTOS = 'public/playgamic/eventos'
const SEGUIDORES = 'public/playgamic/seguidores'
const JUEGOS_PUBLICOS = 'public/playgamic/juegos.json'

function claveUsuario(direccion) {
  return String(direccion || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
}

function normalizar(direccion) {
  return String(direccion || '').trim().toLowerCase()
}

async function enviarEvento(destino, datos) {
  const d = normalizar(destino)
  if (!d) return
  const id = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`
  const evento = {
    tipo: String(datos.tipo || ''),
    id,
    actor: normalizar(datos.actor),
    partidaId: String(datos.partidaId || ''),
    titulo: String(datos.titulo || 'Partida'),
    privada: Boolean(datos.privada),
    anfitrion: normalizar(datos.anfitrion),
    fecha: String(datos.fecha || ''),
    hora: String(datos.hora || ''),
    lugar: String(datos.lugar || ''),
    grupoId: String(datos.grupoId || ''),
    sujeto: normalizar(datos.sujeto),
    creada: new Date().toISOString(),
  }
  const env = await cifrarParaConFirma(d, new TextEncoder().encode(JSON.stringify(evento)))
  await escribirJson('servidor', `${EVENTOS}/${claveUsuario(d)}/${id}.json`, {
    v: 1, tipo: 'evento', id, creada: evento.creada, ...env,
  })
}

export async function notificarCambioParticipacion({
  tipo, destinos, actor, partidaId, titulo, privada = false, anfitrion = '', fecha = '', hora = '', lugar = '',
}) {
  const a = normalizar(actor)
  if (!a || !partidaId) return
  const lista = [...new Set((destinos || []).map(normalizar).filter((d) => d && d !== a))]
  await Promise.all(lista.map(async (d) => {
    try {
      await enviarEvento(d, { tipo, actor: a, partidaId, titulo, privada, anfitrion, fecha, hora, lugar })
    } catch (e) { /* destinatario sin clave pública o sin red */ }
  }))
}


export async function notificarNuevoSeguidor(destino, actor = '') {
  const d = normalizar(destino)
  const a = normalizar(actor || rs.almacenes.usuario?.direccion || '')
  if (!d || !a || d === a) return
  try {
    await enviarEvento(d, { tipo: 'seguidor', actor: a, titulo: '' })
  } catch (e) { /* destinatario sin clave pública o sin red */ }
}

export async function notificarPartidaNueva(doc) {
  const autor = normalizar(doc?.autor)
  if (!autor || !doc?.id) return
  let items = {}
  try {
    items = await listar('servidor', `${SEGUIDORES}/${claveUsuario(autor)}`)
  } catch (e) { return }
  const destinos = []
  for (const nombre of Object.keys(items || {})) {
    if (!nombre.endsWith('.json')) continue
    try {
      const { documento } = await leerJson('servidor', `${SEGUIDORES}/${claveUsuario(autor)}/${nombre}`)
      const de = normalizar(documento?.de)
      if (de && de !== autor) destinos.push(de)
    } catch (e) { /* seguidor ilegible */ }
  }
  const juegosNuevos = (doc.juegos || []).map((j) => Number(j?.id)).filter((n) => Number.isFinite(n) && n > 0)
  await Promise.all([...new Set(destinos)].map(async (d) => {
    try {
      if (juegosNuevos.length) {
        const perfilJuegos = await leerPublicoJson(d, JUEGOS_PUBLICOS)
        const noQuiere = new Set((perfilJuegos?.noQuieroJugar || []).map((j) => Number(j?.id)).filter((n) => Number.isFinite(n)))
        if (juegosNuevos.some((id) => noQuiere.has(id))) return
      }
      await enviarEvento(d, {
        tipo: 'partida-nueva', actor: autor, partidaId: doc.id, titulo: doc.titulo,
        privada: false, anfitrion: autor, fecha: doc.fecha, hora: doc.hora, lugar: doc.lugar,
      })
    } catch (e) { /* sin clave pública o sin red */ }
  }))
}


export async function notificarEventoGrupo(destinos, { tipo, actor, grupoId, titulo, sujeto = '' }) {
  const a = normalizar(actor)
  if (!a || !grupoId) return
  const lista = [...new Set((destinos || []).map(normalizar).filter((d) => d && d !== a))]
  await Promise.all(lista.map(async (d) => {
    try {
      await enviarEvento(d, { tipo, actor: a, grupoId, titulo, sujeto })
    } catch (e) { /* destinatario sin clave pública o sin red */ }
  }))
}
