import { rs, escribirJson, leerJson, SERVIDOR_POR_DEFECTO } from './rs.js'
import { leerPublicoJson, listarPublico } from './publico.js'
import {
  asegurarIdentidad, cifrarParaConFirma, descifrarSobre, cifrarBloque, descifrarBloque,
  firmar, verificar,
} from './claves.js'
import { leerSeguidores } from './siguiendo.js'
import { t } from './i18n.js'

// Grupos de personas: la ficha del grupo y sus mensajes viven en la parte
// pública del almacén del indexador. La clave del grupo es aleatoria y se
// reparte cifrada (ECDH) a cada miembro dentro de la ficha del grupo.

const RAIZ = 'public/playgamic/grupos'
const almacenIndice = () => String(rs.almacenes.servidor?.direccion || SERVIDOR_POR_DEFECTO).toLowerCase()
const miDireccion = () => String(rs.almacenes.usuario?.direccion || '').toLowerCase()
const aadGrupo = (id) => `playgamic:grupo:${id}`

function idNuevo() {
  return `g-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`
}

// Amistades = personas a las que sigo y que también me siguen. Solo esas se
// pueden añadir a un grupo.
async function amistadesSet() {
  const mi = miDireccion()
  let siguiendo = []
  try {
    const { documento } = await leerJson('usuario', 'playgamic/siguiendo.json')
    siguiendo = (documento && Array.isArray(documento.siguiendo) ? documento.siguiendo : [])
      .map((x) => String(x && x.direccion ? x.direccion : '').toLowerCase())
      .filter(Boolean)
  } catch (e) { /* sin lista */ }
  const sigoSet = new Set(siguiendo)
  const seguidores = await leerSeguidores(mi).catch(() => [])
  const amigos = new Set()
  for (const s of seguidores) {
    const d = String(s && s.direccion ? s.direccion : '').toLowerCase()
    if (sigoSet.has(d)) amigos.add(d)
  }
  return amigos
}

export async function crearGrupo(nombre, miembros) {
  const id = idNuevo()
  const clave = crypto.getRandomValues(new Uint8Array(32))
  const mi = miDireccion()
  const lista = [...new Set([mi, ...miembros.map((d) => String(d || '').toLowerCase())])]
    .filter(Boolean)
  const amigos = await amistadesSet()
  if (lista.some((d) => d !== mi && !amigos.has(d))) {
    throw new Error(t('Solo se pueden añadir amistades al grupo.'))
  }
  const llaves = []
  for (const d of lista) llaves.push(await cifrarParaConFirma(d, clave))
  const doc = {
    v: 1,
    id,
    nombre: String(nombre || '').trim().slice(0, 80) || t('Grupo'),
    creador: mi,
    miembros: lista,
    llaves,
    creado: new Date().toISOString(),
  }
  await escribirJson('servidor', `${RAIZ}/${id}.json`, doc)
  return doc
}

export async function leerGrupo(id) {
  const doc = await leerPublicoJson(almacenIndice(), `${RAIZ}/${id}.json`)
  if (!doc || !doc.id) return null
  return doc
}

export async function listarMisGrupos() {
  const mi = miDireccion()
  const items = await listarPublico(almacenIndice(), RAIZ)
  const docs = []
  for (const nombre of Object.keys(items || {})) {
    if (!nombre.endsWith('.json')) continue
    try {
      const doc = await leerPublicoJson(almacenIndice(), `${RAIZ}/${nombre}`)
      if (doc && Array.isArray(doc.miembros) && doc.miembros.includes(mi)) docs.push(doc)
    } catch (e) { /* ficha ilegible */ }
  }
  docs.sort((a, b) => String(b.creado || '').localeCompare(String(a.creado || '')))
  return docs
}

export async function claveDeGrupo(doc) {
  const mi = miDireccion()
  const env = (doc.llaves || []).find((e) => String(e.para || '').toLowerCase() === mi && e.de)
  if (!env) throw new Error(t('No tienes la clave de este grupo.'))
  return descifrarSobre(env)
}

export async function anadirMiembrosGrupo(doc, nuevos) {
  const mi = miDireccion()
  const actuales = (doc.miembros || []).map((d) => String(d).toLowerCase())
  if (!actuales.includes(mi)) {
    throw new Error(t('No perteneces a este grupo.'))
  }
  const clave = await claveDeGrupo(doc)
  const amigos = await amistadesSet()
  for (const d of nuevos.map((x) => String(x || '').toLowerCase())) {
    if (d && !amigos.has(d)) throw new Error(t('Solo se pueden añadir amistades al grupo.'))
  }
  const miembros = new Set((doc.miembros || []).map((d) => String(d).toLowerCase()))
  const llaves = [...(doc.llaves || [])]
  for (const d of nuevos.map((x) => String(x || '').toLowerCase())) {
    if (!d || miembros.has(d)) continue
    miembros.add(d)
    llaves.push(await cifrarParaConFirma(d, clave))
  }
  const nuevo = {
    ...doc,
    miembros: [...miembros],
    llaves,
    actualizado: new Date().toISOString(),
  }
  await escribirJson('servidor', `${RAIZ}/${doc.id}.json`, nuevo)
  return nuevo
}

export async function enviarMensajeGrupo(id, texto, doc) {
  const iden = await asegurarIdentidad()
  const autor = String(iden.direccion || '').toLowerCase()
  const mi = miDireccion()
  if (!(doc.miembros || []).map((d) => String(d).toLowerCase()).includes(mi)) {
    throw new Error(t('No perteneces a este grupo.'))
  }
  const limpio = String(texto || '').trim()
  if (!limpio) throw new Error(t('Escribe un mensaje.'))
  const clave = await claveDeGrupo(doc)
  const enviado = new Date().toISOString()
  const contenido = { v: 1, grupo: id, autor, texto: limpio.slice(0, 2000), enviado }
  const bloque = await cifrarBloque(
    clave,
    new TextEncoder().encode(JSON.stringify(contenido)),
    aadGrupo(id)
  )
  const firma = await firmar(`${id}|${autor}|${enviado}|${bloque.iv}|${bloque.datos}`)
  const archivo = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}.json`
  await escribirJson('servidor', `${RAIZ}/${id}/mensajes/${archivo}`, {
    v: 1,
    tipo: 'mensaje-grupo',
    grupo: id,
    autor,
    enviado,
    iv: bloque.iv,
    datos: bloque.datos,
    firma,
  })
  return { ...contenido, id: archivo }
}

export async function cargarMensajesGrupo(id, doc) {
  let clave
  try {
    clave = await claveDeGrupo(doc)
  } catch (e) {
    return []
  }
  const items = await listarPublico(almacenIndice(), `${RAIZ}/${id}/mensajes`)
  const miembros = new Set((doc.miembros || []).map((d) => String(d).toLowerCase()))
  const mi = miDireccion()
  const out = []
  for (const nombre of Object.keys(items || {})) {
    if (!nombre.endsWith('.json')) continue
    try {
      const m = await leerPublicoJson(almacenIndice(), `${RAIZ}/${id}/mensajes/${nombre}`)
      if (!m || !m.iv || !m.datos) continue
      const autor = String(m.autor || '').toLowerCase()
      if (!miembros.has(autor)) continue
      const ok = await verificar(autor, `${id}|${autor}|${m.enviado}|${m.iv}|${m.datos}`, m.firma)
      if (!ok) continue
      const claro = await descifrarBloque(clave, { iv: m.iv, datos: m.datos }, aadGrupo(id))
      const contenido = JSON.parse(new TextDecoder().decode(claro))
      out.push({
        id: nombre,
        autor: String(contenido.autor || autor).toLowerCase(),
        texto: String(contenido.texto || ''),
        enviado: String(contenido.enviado || m.enviado || ''),
        mio: autor === mi,
      })
    } catch (e) { /* mensaje ilegible */ }
  }
  out.sort((a, b) => String(a.enviado).localeCompare(String(b.enviado)))
  return out
}
