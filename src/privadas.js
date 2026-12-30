import { reactive } from 'vue'
import { rs, listar, listarEntradas, leerJson, escribirJson, borrar } from './rs.js'
import { leerPublicoJson, listarPublico } from './publico.js'
import {
  asegurarIdentidad, cifrarJson, descifrarJson, cifrarParaConFirma, descifrarSobre, b64url, deB64url, huella,
} from './claves.js'
import { normalizar, claveUsuario, cargarApuntes, apuntarse, camposCambiadosPartida, avisarSistemaChatPartida, notificarExpulsionPartida } from './partidas.js'
import { anunciarInvitacion, quitarAvisoInvitacion } from './avisos.js'
import { t } from './i18n.js'

// Partidas privadas:
// - El documento cifrado (AES-GCM con la clave Kp) vive en la parte pública de
//   quien organiza: public/playgamic/privadas/<id>.json. Ahí dentro va todo,
//   incluidas las listas de expulsados (fueraPartida / fueraChat).
// - La clave Kp la guarda cada persona con acceso en su parte privada:
//   playgamic/partidas-privadas/<id>.json (clave + anfitrión + versión).
// - Cualquiera con acceso puede invitar: sobre con Kp cifrado a la clave pública
//   del invitado, en public/playgamic/invitaciones/<claveInvitado>/ del indexador.
// - Al expulsar, el anfitrión rota Kp (versión nueva) y reparte la clave nueva
//   con sobres en su almacén (public/playgamic/privadas/<id>/llaves/<v>/<huella>).
//   Los demás la recogen solos al abrir la app (sincronizarLlaves).

const DOCS = 'public/playgamic/privadas'
const MIS_CLAVES = 'playgamic/partidas-privadas'
const INVITACIONES = 'public/playgamic/invitaciones'
const ENVIADAS = 'playgamic/invitaciones-enviadas'
const MIEMBROS = 'public/playgamic/miembros'

export const privadas = reactive([])
export const privadasEstado = reactive({ cargada: false, cargando: false, error: '' })
export const invitaciones = reactive([])
export const invitacionesEstado = reactive({ cargando: false, error: '' })

// id → { claveB64, anfitrion, version, rol }
const claves = new Map()

function miDireccion() {
  return String(rs.almacenes.usuario?.direccion || '').toLowerCase()
}

const aad = (id) => `playgamic:privada:${id}`

export function claveLocalDe(id) {
  return claves.get(id) || null
}

export function rutaPrivada(id, anfitrion) {
  const [usuario, ...resto] = String(anfitrion || '').toLowerCase().split('@')
  return `/privada/${encodeURIComponent(resto.join('@'))}/${encodeURIComponent(usuario)}/${encodeURIComponent(id)}`
}

export function enlacePrivado(id, anfitrion) {
  const clave = claves.get(id)?.claveB64 || ''
  const ruta = rutaPrivada(id, anfitrion)
  return `${location.origin}${import.meta.env.BASE_URL}`.replace(/\/+$/, '') + ruta + (clave ? `#k=${clave}` : '')
}

async function escribirMeta(meta) {
  await escribirJson('usuario', `${MIS_CLAVES}/${meta.id}.json`, { v: 1, ...meta })
  claves.set(meta.id, { claveB64: meta.clave, anfitrion: meta.anfitrion, version: Number(meta.version) || 1, rol: meta.rol || 'miembro' })
}

async function leerMetas() {
  const items = await listar('usuario', MIS_CLAVES)
  const out = []
  for (const nombre of Object.keys(items)) {
    if (!nombre.endsWith('.json')) continue
    try {
      const { documento } = await leerJson('usuario', `${MIS_CLAVES}/${nombre}`)
      if (documento && documento.id && documento.clave && documento.anfitrion) out.push(documento)
    } catch (e) { /* meta ilegible */ }
  }
  return out
}

async function descifrarPartida(anfitrion, id, claveBytes) {
  const env = await leerPublicoJson(anfitrion, `${DOCS}/${id}.json`)
  if (!env || !env.sobre) throw new Error(t('La partida privada no existe o ya no está disponible.'))
  const doc = await descifrarJson(claveBytes, env.sobre, aad(id))
  return {
    ...normalizar(doc),
    privada: true,
    anfitrion: String(env.autor || anfitrion).toLowerCase(),
    version: Number(doc.version) || 1,
    fueraPartida: Array.isArray(doc.fueraPartida) ? doc.fueraPartida.map(String) : [],
    fueraChat: Array.isArray(doc.fueraChat) ? doc.fueraChat.map(String) : [],
  }
}

async function registrarMiembro(id, anfitrion) {
  const mi = miDireccion()
  if (!mi) return
  try {
    await escribirJson('servidor', `${MIEMBROS}/${id}/${claveUsuario(mi)}.json`, {
      v: 1, partida: id, autor: mi, anfitrion, creado: new Date().toISOString(),
    })
  } catch (e) { /* el registro de miembros es solo para repartir rotaciones */ }
}

async function direccionesMiembros(id, doc) {
  const set = new Set()
  if (doc?.autor) set.add(String(doc.autor).toLowerCase())
  try {
    const items = await listar('servidor', `${MIEMBROS}/${id}`)
    for (const nombre of Object.keys(items)) {
      if (!nombre.endsWith('.json')) continue
      try {
        const { documento } = await leerJson('servidor', `${MIEMBROS}/${id}/${nombre}`)
        if (documento?.autor) set.add(String(documento.autor).toLowerCase())
      } catch (e) { /* ilegible */ }
    }
  } catch (e) { /* sin carpeta */ }
  try {
    const apuntes = await cargarApuntes(id)
    for (const a of apuntes) if (a?.autor) set.add(String(a.autor).toLowerCase())
  } catch (e) { /* sin apuntes */ }
  return set
}

export async function crearPrivada(p) {
  const direccion = miDireccion()
  if (!direccion) throw new Error(t('Conecta tu almacén de usuario.'))
  await asegurarIdentidad()
  const clave = crypto.getRandomValues(new Uint8Array(32))
  const doc = { ...normalizar(p), autor: direccion, version: 1, fueraPartida: [], fueraChat: [] }
  const sobre = await cifrarJson(clave, doc, aad(doc.id))
  await escribirJson('usuario', `${DOCS}/${doc.id}.json`, { v: 1, tipo: 'partida-privada', id: doc.id, autor: direccion, creada: doc.creada, sobre })
  await escribirMeta({ id: doc.id, anfitrion: direccion, clave: b64url(clave), version: 1, rol: 'anfitrion', creada: doc.creada })
  await registrarMiembro(doc.id, direccion)
  claves.set(doc.id, { claveB64: b64url(clave), anfitrion: direccion, version: 1, rol: 'anfitrion' })
  const item = { ...doc, privada: true, anfitrion: direccion }
  privadas.push(item)
  await avisarSistemaChatPartida(doc.id, 'creada', direccion)
  return item
}

// Vista de enlace: descifra con la clave que va en el # del enlace (o con la guardada).
export async function leerPrivadaAnonima(host, usuario, id, claveB64) {
  const anfitrion = `${usuario}@${host}`.toLowerCase()
  return await descifrarPartida(anfitrion, id, deB64url(claveB64))
}

export async function guardarAccesoLocal(id, anfitrion, claveB64, version = 1) {
  const existente = claves.get(id)
  if (existente && existente.version >= version) return
  await escribirMeta({ id, anfitrion, clave: claveB64, version, rol: 'miembro', creada: new Date().toISOString() })
  await registrarMiembro(id, anfitrion)
}

// Recoge rotaciones del anfitrión sin que el miembro tenga que hacer nada.
export async function sincronizarLlaves() {
  const mi = miDireccion()
  if (!mi) return
  for (const meta of await leerMetas()) {
    try {
      const items = await listarPublico(meta.anfitrion, `${DOCS}/${meta.id}/llaves`)
      const versiones = Object.keys(items).map((k) => k.replace(/\/+$/, '')).filter((k) => /^\d+$/.test(k)).map(Number)
      const max = versiones.length ? Math.max(...versiones) : 0
      if (max <= (Number(meta.version) || 0)) {
        claves.set(meta.id, { claveB64: meta.clave, anfitrion: meta.anfitrion, version: Number(meta.version) || 1, rol: meta.rol || 'miembro' })
        continue
      }
      const nombre = await huella(`llave:${meta.id}:${mi}`)
      const env = await leerPublicoJson(meta.anfitrion, `${DOCS}/${meta.id}/llaves/${max}/${nombre}.json`)
      if (!env) {
        // Hay versión nueva y no tengo sobre: me han echado. Pierdo el acceso.
        try { await borrar('usuario', `${MIS_CLAVES}/${meta.id}.json`) } catch (e) { /* nada */ }
        claves.delete(meta.id)
        continue
      }
      const nueva = await descifrarSobre(env)
      const doc = await descifrarPartida(meta.anfitrion, meta.id, nueva)
      if (doc.version > (Number(meta.version) || 0)) {
        await escribirMeta({ ...meta, clave: b64url(nueva), version: doc.version })
      }
    } catch (e) { /* sin red o sobre de otra versión: se conserva lo que había */ }
  }
}

export async function cargarPrivadas() {
  if (!rs.almacenes.usuario?.token) return
  privadasEstado.cargando = true
  privadasEstado.error = ''
  try {
    await sincronizarLlaves()
    const metas = await leerMetas()
    const docs = []
    for (const meta of metas) {
      try {
        const doc = await descifrarPartida(meta.anfitrion, meta.id, deB64url(meta.clave))
        claves.set(meta.id, { claveB64: meta.clave, anfitrion: meta.anfitrion, version: Number(meta.version) || 1, rol: meta.rol || 'miembro' })
        docs.push(doc)
      } catch (e) { /* partida ilegible o perdida */ }
    }
    privadas.splice(0, privadas.length, ...docs)
  } catch (e) {
    privadasEstado.error = e.message || t('No se han podido leer tus partidas privadas.')
  } finally {
    privadasEstado.cargando = false
    privadasEstado.cargada = true
  }
}

async function registrarInvitacionEnviada(partidaId, destino, anfitrion, tipo, archivo) {
  const mi = miDireccion()
  const d = String(destino || '').trim().toLowerCase()
  if (!mi || !partidaId || !d || !archivo) return
  try {
    await escribirJson('servidor', `${ENVIADAS}/${claveUsuario(partidaId)}/${claveUsuario(mi)}/${claveUsuario(d)}.json`, {
      v: 1,
      partida: String(partidaId),
      de: mi,
      para: d,
      anfitrion: String(anfitrion || '').toLowerCase(),
      tipo: tipo || 'publica',
      archivo: String(archivo),
      creada: new Date().toISOString(),
    })
  } catch (e) { /* si no se puede anotar, la invitación sigue enviándose */ }
}

// Invitaciones de una partida (las haya enviado quien las haya enviado) y su
// estado: aceptada si ya figura entre los participantes, descartada si el
// archivo de invitación ya no está, o pendiente mientras siga ahí.
export async function leerInvitacionesPartida(partidaId, participantes = []) {
  const mi = miDireccion()
  const id = String(partidaId || '')
  if (!id) return []
  const setParticipantes = new Set((participantes || []).map((x) => String(x || '').toLowerCase()))
  const salida = []
  const vistos = new Set()
  const raizPartida = `${ENVIADAS}/${claveUsuario(id)}`
  let carpetas = []
  try {
    const ent = await listarEntradas('servidor', raizPartida)
    carpetas = ent.carpetas || []
  } catch (e) { carpetas = [] }
  for (const carpetaInvitador of carpetas) {
    let items = {}
    try { items = await listar('servidor', `${raizPartida}/${carpetaInvitador}`) } catch (e) { continue }
    for (const nombre of Object.keys(items || {})) {
      if (!nombre.endsWith('.json')) continue
      try {
        const { documento } = await leerJson('servidor', `${raizPartida}/${carpetaInvitador}/${nombre}`)
        if (!documento || !documento.para) continue
        const para = String(documento.para).toLowerCase()
        const de = String(documento.de || '').toLowerCase()
        const claveVisto = `${de}|${para}`
        if (vistos.has(claveVisto)) continue
        vistos.add(claveVisto)
        salida.push({
          partida: id,
          para,
          de,
          anfitrion: String(documento.anfitrion || '').toLowerCase(),
          tipo: String(documento.tipo || 'publica'),
          archivo: String(documento.archivo || ''),
          creada: String(documento.creada || ''),
        })
      } catch (e) { /* registro ilegible */ }
    }
  }
  // Invitaciones antiguas (anteriores al registro): se buscan por el nombre
  // del archivo, que empieza por el id de la partida.
  try {
    const raiz = await listarEntradas('servidor', INVITACIONES)
    for (const carpetaInvitado of raiz.carpetas || []) {
      let archivos = {}
      try { archivos = await listar('servidor', `${INVITACIONES}/${carpetaInvitado}`) } catch (e) { continue }
      for (const nombre of Object.keys(archivos || {})) {
        if (!nombre.endsWith('.json') || !nombre.startsWith(`${id}-`)) continue
        try {
          const ruta = `${INVITACIONES}/${carpetaInvitado}/${nombre}`
          const { documento } = await leerJson('servidor', ruta)
          if (!documento || String(documento.partida) !== id) continue
          const para = String(documento.para || '').toLowerCase()
          const de = String(documento.de || '').toLowerCase()
          if (!para || !de) continue
          const claveVisto = `${de}|${para}`
          if (vistos.has(claveVisto)) continue
          vistos.add(claveVisto)
          salida.push({
            partida: id,
            para,
            de,
            anfitrion: String(documento.anfitrion || '').toLowerCase(),
            tipo: documento.tipo === 'invitacion' ? 'privada' : 'publica',
            archivo: ruta,
            creada: String(documento.creada || ''),
          })
        } catch (e) { /* invitación ilegible */ }
      }
    }
  } catch (e) { /* sin invitaciones antiguas */ }
  for (const inv of salida) {
    if (setParticipantes.has(inv.para)) {
      inv.estado = 'aceptada'
      continue
    }
    let existe = true
    if (inv.archivo) {
      try {
        const { documento } = await leerJson('servidor', inv.archivo)
        existe = Boolean(documento)
      } catch (e) { /* no se puede comprobar ahora */ }
    }
    inv.estado = existe ? 'pendiente' : 'descartada'
  }
  salida.sort((a, b) => String(b.creada).localeCompare(String(a.creada)))
  return salida
}

// Cualquiera con la clave de la partida puede invitar a otra persona.
export async function invitarPrivada(partidaId, destino) {
  const mi = miDireccion()
  const meta = claves.get(partidaId)
  if (!mi || !meta) throw new Error(t('No tienes la clave de esta partida.'))
  const d = String(destino || '').trim().toLowerCase()
  if (!/^[a-z0-9._+-]+@[a-z0-9.-]+$/.test(d)) throw new Error(t('escribeDireccionUsuarioServidor'))
  if (d === mi) throw new Error(t('No hace falta que te invites a ti.'))
  await asegurarIdentidad()
  const env = await cifrarParaConFirma(d, deB64url(meta.claveB64))
  const archivo = `${partidaId}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}.json`
  const rutaInvitacion = `${INVITACIONES}/${claveUsuario(d)}/${archivo}`
  await escribirJson('servidor', rutaInvitacion, {
    v: 1, tipo: 'invitacion', partida: partidaId, anfitrion: meta.anfitrion, creada: new Date().toISOString(), ...env,
  })
  await registrarInvitacionEnviada(partidaId, d, meta.anfitrion, 'privada', rutaInvitacion)
  return true
}

// Invitación a una partida pública: queda en el almacén del servidor para que
// le aparezca a la persona invitada en «Mis partidas» y le avise.
export async function invitarPublica(partida, destino) {
  const mi = miDireccion()
  const d = String(destino || '').trim().toLowerCase()
  if (!mi) throw new Error(t('Conecta tu almacén de usuario.'))
  if (!partida || !partida.id) throw new Error(t('La partida no tiene identificador.'))
  if (!/^[a-z0-9._+-]+@[a-z0-9.-]+$/.test(d)) throw new Error(t('escribeDireccionUsuarioServidor'))
  if (d === mi) throw new Error(t('No hace falta que te invites a ti.'))
  const archivo = `${partida.id}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}.json`
  const aviso = JSON.stringify({
    titulo: partida.titulo || 'Partida',
    fecha: partida.fecha || '',
    hora: partida.hora || '',
    lugar: partida.lugar || '',
  })
  const env = await cifrarParaConFirma(d, new TextEncoder().encode(aviso))
  const rutaInvitacion = `${INVITACIONES}/${claveUsuario(d)}/${archivo}`
  await escribirJson('servidor', rutaInvitacion, {
    v: 1,
    tipo: 'invitacion-publica',
    partida: partida.id,
    anfitrion: String(partida.autor || '').toLowerCase(),
    creada: new Date().toISOString(),
    ...env,
  })
  await registrarInvitacionEnviada(partida.id, d, partida.autor, 'publica', rutaInvitacion)
  return true
}

// Al convertir una partida pública en privada, quienes ya estaban apuntados
// o tenían una invitación pública pendiente reciben una invitación privada
// nueva con la clave, y se retiran las invitaciones públicas antiguas.
export async function convertirAccesoPublicoAPrivada(partidaId) {
  const id = String(partidaId || '')
  const mi = miDireccion()
  if (!id || !mi) return { destinos: 0, errores: [] }
  const destinos = new Set()
  try {
    for (const a of await cargarApuntes(id)) {
      const d = String(a?.autor || '').toLowerCase()
      if (d) destinos.add(d)
    }
  } catch (e) { /* sin apuntes */ }
  const viejas = []
  try {
    const raiz = await listarEntradas('servidor', INVITACIONES)
    for (const carpeta of raiz.carpetas || []) {
      const rutaCarpeta = `${INVITACIONES}/${carpeta}`
      let items = {}
      try { items = await listar('servidor', rutaCarpeta) } catch (e) { continue }
      for (const nombre of Object.keys(items || {})) {
        if (!nombre.endsWith('.json')) continue
        const ruta = `${rutaCarpeta}/${nombre}`
        try {
          const { documento } = await leerJson('servidor', ruta)
          if (!documento || documento.tipo !== 'invitacion-publica' || String(documento.partida) !== id) continue
          const para = String(documento.para || '').toLowerCase()
          if (para) destinos.add(para)
          viejas.push(ruta)
        } catch (e) { /* invitación ilegible */ }
      }
    }
  } catch (e) { /* sin carpeta de invitaciones */ }
  destinos.delete(mi)
  const errores = []
  for (const d of destinos) {
    try {
      await invitarPrivada(id, d)
    } catch (e) {
      errores.push({ direccion: d, error: e.message || String(e) })
    }
  }
  for (const ruta of viejas) {
    try { await borrar('servidor', ruta) } catch (e) { /* nada */ }
  }
  return { destinos: destinos.size, errores }
}

export async function cargarInvitaciones() {
  if (!rs.almacenes.usuario?.token) return
  const mi = miDireccion()
  invitacionesEstado.cargando = true
  invitacionesEstado.error = ''
  try {
    await asegurarIdentidad().catch(() => {})
    const carpeta = `${INVITACIONES}/${claveUsuario(mi)}`
    let items = {}
    try { items = await listar('servidor', carpeta) } catch (e) { items = {} }
    const lista = []
    for (const nombre of Object.keys(items)) {
      if (!nombre.endsWith('.json')) continue
      try {
        const { documento } = await leerJson('servidor', `${carpeta}/${nombre}`)
        if (!documento) continue
        if (documento.tipo === 'invitacion-publica') {
          if (claves.has(documento.partida)) continue
          let meta = { titulo: documento.titulo || 'Partida', fecha: documento.fecha || '', hora: documento.hora || '', lugar: documento.lugar || '' }
          if (documento.sobre) {
            try {
              const claro = await descifrarSobre(documento)
              const json = JSON.parse(new TextDecoder().decode(claro))
              meta = {
                titulo: json.titulo || meta.titulo,
                fecha: json.fecha || '',
                hora: json.hora || '',
                lugar: json.lugar || '',
              }
            } catch (e) { continue }
          }
          const item = {
            archivo: nombre, ruta: `${carpeta}/${nombre}`, partida: documento.partida,
            anfitrion: String(documento.anfitrion || '').toLowerCase(),
            de: String(documento.de || '').toLowerCase(),
            titulo: meta.titulo, fecha: meta.fecha,
            hora: meta.hora, lugar: meta.lugar,
            creada: documento.creada || '', publica: true, privada: false,
            rutaPagina: documento.partida ? `/partida/${documento.partida}` : '/',
          }
          lista.push(item)
          anunciarInvitacion(item)
          continue
        }
        if (documento.tipo !== 'invitacion' || !documento.sobre) continue
        if (claves.has(documento.partida)) continue
        const clave = await descifrarSobre(documento)
        const doc = await descifrarPartida(documento.anfitrion, documento.partida, clave)
        const item = {
          archivo: nombre, ruta: `${carpeta}/${nombre}`, partida: documento.partida,
          anfitrion: String(documento.anfitrion || '').toLowerCase(), de: String(documento.de || '').toLowerCase(),
          titulo: doc.titulo, fecha: doc.fecha, hora: doc.hora, lugar: doc.lugar,
          creada: documento.creada || '', claveB64: b64url(clave), version: doc.version,
          privada: true, publica: false,
        }
        item.rutaPagina = `${rutaPrivada(item.partida, item.anfitrion)}#k=${item.claveB64}`
        lista.push(item)
        anunciarInvitacion(item)
      } catch (e) { /* invitación inválida, caducada o de otra persona */ }
    }
    invitaciones.splice(0, invitaciones.length, ...lista)
  } catch (e) {
    invitacionesEstado.error = e.message || t('No se han podido leer las invitaciones.')
  } finally {
    invitacionesEstado.cargando = false
  }
}

export async function aceptarInvitacion(inv) {
  const mi = miDireccion()
  if (inv.publica) {
    if (mi) {
      try { await apuntarse(inv.partida, mi, { titulo: inv.titulo, privada: false, anfitrion: inv.anfitrion, fecha: inv.fecha, hora: inv.hora, lugar: inv.lugar }) } catch (e) { /* ya apuntado o sin plaza */ }
    }
  } else {
    await escribirMeta({ id: inv.partida, anfitrion: inv.anfitrion, clave: inv.claveB64, version: inv.version || 1, rol: 'miembro', creada: new Date().toISOString() })
    await registrarMiembro(inv.partida, inv.anfitrion)
    if (mi) {
      try { await apuntarse(inv.partida, mi, { titulo: inv.titulo, privada: true, anfitrion: inv.anfitrion, fecha: inv.fecha, hora: inv.hora, lugar: inv.lugar }) } catch (e) { /* ya apuntado o sin plaza */ }
    }
  }
  try { await borrar('servidor', inv.ruta) } catch (e) { /* nada */ }
  const i = invitaciones.findIndex((x) => x.ruta === inv.ruta)
  if (i >= 0) invitaciones.splice(i, 1)
  quitarAvisoInvitacion(inv.ruta)
  if (!inv.publica) await cargarPrivadas()
}

export async function descartarInvitacion(inv) {
  try { await borrar('servidor', inv.ruta) } catch (e) { /* nada */ }
  const i = invitaciones.findIndex((x) => x.ruta === inv.ruta)
  if (i >= 0) invitaciones.splice(i, 1)
  quitarAvisoInvitacion(inv.ruta)
}

// El anfitrión echa a alguien: rota la clave y reparte la nueva a los que quedan
// (ellos la cogen solos; no hace falta reenviarles nada).
export async function expulsarDePrivada(partidaId, direccion) {
  const mi = miDireccion()
  const meta = claves.get(partidaId)
  if (!mi || !meta) throw new Error(t('No tienes la clave de esta partida.'))
  if (meta.rol !== 'anfitrion') throw new Error(t('Solo quien organiza puede echar de esta partida.'))
  const objetivo = String(direccion || '').toLowerCase()
  if (!objetivo || objetivo === mi) throw new Error(t('No puedes echarte a ti.'))

  const doc = await descifrarPartida(mi, partidaId, deB64url(meta.claveB64))
  const fueraPartida = new Set((doc.fueraPartida || []).map((x) => String(x).toLowerCase()))
  fueraPartida.add(objetivo)
  const version = (doc.version || 1) + 1
  const nueva = crypto.getRandomValues(new Uint8Array(32))
  const actualizado = {
    ...normalizar(doc), autor: mi, version, fueraPartida: [...fueraPartida],
    fueraChat: (doc.fueraChat || []).map((x) => String(x).toLowerCase()),
  }
  const sobre = await cifrarJson(nueva, actualizado, aad(partidaId))
  await escribirJson('usuario', `${DOCS}/${partidaId}.json`, { v: 1, tipo: 'partida-privada', id: partidaId, autor: mi, creada: doc.creada, version, sobre })
  await escribirMeta({ id: partidaId, anfitrion: mi, clave: b64url(nueva), version, rol: 'anfitrion', creada: meta.creada || doc.creada })
  await registrarMiembro(partidaId, mi)

  const destinatarios = await direccionesMiembros(partidaId, actualizado)
  destinatarios.delete(mi)
  await Promise.all([...destinatarios].map(async (d) => {
    if (fueraPartida.has(d)) return
    try {
      const env = await cifrarParaConFirma(d, nueva)
      const nombre = await huella(`llave:${partidaId}:${d}`)
      await escribirJson('usuario', `${DOCS}/${partidaId}/llaves/${version}/${nombre}.json`, {
        v: 1, tipo: 'llave-partida', partida: partidaId, version, ...env,
      })
    } catch (e) { /* sin clave pública: no se le puede repartir */ }
  }))

  const item = { ...normalizar(actualizado), privada: true, anfitrion: mi, version, fueraPartida: [...fueraPartida], fueraChat: actualizado.fueraChat }
  const i = privadas.findIndex((x) => x.id === partidaId)
  if (i >= 0) privadas.splice(i, 1, item)
  else privadas.push(item)
  await avisarSistemaChatPartida(partidaId, 'expulsion', objetivo)
  await notificarExpulsionPartida(item, objetivo)
  return item
}

// Relee el documento de la partida privada con mi clave (para ver cambios del
// anfitrión, como fueraChat, sin rotar nada).
export async function refrescarPrivada(id) {
  const meta = claves.get(id)
  if (!meta) return null
  try {
    const doc = await descifrarPartida(meta.anfitrion, id, deB64url(meta.claveB64))
    const i = privadas.findIndex((x) => x.id === id)
    if (i >= 0) privadas.splice(i, 1, doc)
    else privadas.push(doc)
    return doc
  } catch (e) {
    return null
  }
}

// El anfitrión cambia listas (p. ej. fueraChat) sin tocar la clave.
export async function actualizarPrivada(partidaId, cambios) {
  const mi = miDireccion()
  const meta = claves.get(partidaId)
  if (!mi || !meta) throw new Error(t('No tienes la clave de esta partida.'))
  if (meta.rol !== 'anfitrion') throw new Error(t('Solo quien organiza puede cambiar la partida.'))
  const doc = await descifrarPartida(mi, partidaId, deB64url(meta.claveB64))
  const base = {
    ...normalizar(doc),
    autor: mi,
    version: doc.version,
    fueraPartida: doc.fueraPartida,
    fueraChat: doc.fueraChat,
    ...cambios,
  }
  const sobre = await cifrarJson(deB64url(meta.claveB64), base, aad(partidaId))
  await escribirJson('usuario', `${DOCS}/${partidaId}.json`, {
    v: 1, tipo: 'partida-privada', id: partidaId, autor: mi, creada: doc.creada, version: doc.version, sobre,
  })
  const item = {
    ...normalizar(base), privada: true, anfitrion: mi, version: doc.version,
    fueraPartida: Array.isArray(base.fueraPartida) ? base.fueraPartida : [],
    fueraChat: Array.isArray(base.fueraChat) ? base.fueraChat : [],
  }
  const i = privadas.findIndex((x) => x.id === partidaId)
  if (i >= 0) privadas.splice(i, 1, item)
  else privadas.push(item)
  const camposEditados = camposCambiadosPartida(normalizar(doc), normalizar(base))
  if (camposEditados.length) await avisarSistemaChatPartida(partidaId, 'edicion', mi, { campos: camposEditados })
  return item
}

// Limpia los restos locales de una partida privada que pasa a pública.
async function borrarCarpetaUsuario(ruta) {
  let entradas
  try { entradas = await listarEntradas('usuario', ruta) } catch (e) { return }
  for (const f of entradas.archivos) { try { await borrar('usuario', `${ruta}/${f}`) } catch (e) { /* nada */ } }
  for (const c of entradas.carpetas) await borrarCarpetaUsuario(`${ruta}/${c}`)
}

export async function olvidarPrivadaConvertida(partidaId) {
  try { await borrar('usuario', `${DOCS}/${partidaId}.json`) } catch (e) { /* nada */ }
  await borrarCarpetaUsuario(`${DOCS}/${partidaId}`)
  try { await borrar('usuario', `${MIS_CLAVES}/${partidaId}.json`) } catch (e) { /* nada */ }
  try { await borrar('servidor', `${MIEMBROS}/${partidaId}`) } catch (e) { /* nada */ }
  claves.delete(partidaId)
  const i = privadas.findIndex((x) => x.id === partidaId)
  if (i >= 0) privadas.splice(i, 1)
}
