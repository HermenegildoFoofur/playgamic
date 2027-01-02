import { rs, escribirJson, borrar, SERVIDOR_POR_DEFECTO } from './rs.js'
import { leerPublicoJson, listarPublico } from './publico.js'
import {
  asegurarIdentidad, cifrarParaConFirma, descifrarSobre, cifrarBloque, descifrarBloque,
  firmar, verificar,
} from './claves.js'
import { FONDO_PERFIL_DEFECTO, esFondoPerfilValido, FONDO_IMAGEN_DEFECTO, esFondoImagenValido } from './avatares.js'
import { t } from './i18n.js'
import { notificarEventoGrupo } from './eventos.js'

// Grupos de personas: la ficha del grupo y sus mensajes viven en la parte
// pública del almacén del indexador. La clave del grupo es aleatoria y se
// reparte cifrada (ECDH) a cada miembro o invitado dentro de la ficha.
// A un grupo no se añade a nadie directamente: se invita y la otra persona
// acepta o rechaza la invitación.

const RAIZ = 'public/playgamic/grupos'
const almacenIndice = () => String(rs.almacenes.servidor?.direccion || SERVIDOR_POR_DEFECTO).toLowerCase()
const miDireccion = () => String(rs.almacenes.usuario?.direccion || '').toLowerCase()
const aadGrupo = (id) => `playgamic:grupo:${id}`
const RE_DIRECCION = /^[a-z0-9._+-]+@[a-z0-9.-]+$/

function idNuevo() {
  return `g-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`
}

function normalizarGrupo(doc) {
  if (!doc || !doc.id) return null
  const out = {
    ...doc,
    nombre: String(doc.nombre || t('Grupo')),
    descripcion: String(doc.descripcion || ''),
    fondo: esFondoPerfilValido(doc.fondo) ? String(doc.fondo) : FONDO_PERFIL_DEFECTO,
    fondoImagen: esFondoImagenValido(doc.fondoImagen) ? String(doc.fondoImagen) : FONDO_IMAGEN_DEFECTO,
    icono: String(doc.icono || ''),
    miembros: Array.isArray(doc.miembros) ? doc.miembros.map((d) => String(d).toLowerCase()) : [],
    invitaciones: Array.isArray(doc.invitaciones)
      ? doc.invitaciones.filter((i) => i && i.para).map((i) => ({
          para: String(i.para).toLowerCase(),
          de: String(i.de || '').toLowerCase(),
          fecha: String(i.fecha || ''),
        }))
      : [],
    llaves: Array.isArray(doc.llaves) ? doc.llaves : [],
    llavesAnteriores: Array.isArray(doc.llavesAnteriores)
      ? doc.llavesAnteriores.filter((a) => Array.isArray(a)).map((a) => a.filter((e) => e && e.para && e.sobre))
      : [],
  }
  return out
}

// Mensaje de sistema cifrado con la clave indicada (o la actual del grupo).
export async function enviarSistemaGrupo(id, evento, datos = {}, doc = null, clave = null) {
  const iden = await asegurarIdentidad()
  const autor = String(iden.direccion || '').toLowerCase()
  const d = doc || await leerGrupo(id)
  if (!d) return null
  const claveUsar = clave || await claveDeGrupo(d)
  const enviado = new Date().toISOString()
  const contenido = {
    v: 1,
    grupo: id,
    autor,
    texto: '',
    enviado,
    tipo: 'sistema',
    sistema: { evento: String(evento || ''), ...datos },
  }
  const bloque = await cifrarBloque(claveUsar, new TextEncoder().encode(JSON.stringify(contenido)), aadGrupo(id))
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

export function textoSistemaGrupo(s, resolver = null) {
  if (!s) return ''
  const nombreDe = (d) => {
    if (!d) return '?'
    if (resolver) { try { return resolver(d) || String(d).split('@')[0] } catch (e) { /* nada */ } }
    return String(d).split('@')[0]
  }
  const ev = String(s.evento || '')
  if (ev === 'creado') return t('{nombre} ha creado el grupo.', { nombre: nombreDe(s.actor || s.sujeto) })
  if (ev === 'invitacion') return t('{actor} ha invitado a {sujeto} al grupo.', { actor: nombreDe(s.actor), sujeto: nombreDe(s.sujeto) })
  if (ev === 'entrada') return t('{nombre} se ha unido al grupo.', { nombre: nombreDe(s.sujeto || s.actor) })
  if (ev === 'salida') return t('{nombre} ha salido del grupo.', { nombre: nombreDe(s.sujeto || s.actor) })
  if (ev === 'expulsion') return t('{actor} ha expulsado a {sujeto} del grupo.', { actor: nombreDe(s.actor), sujeto: nombreDe(s.sujeto) })
  if (ev === 'propietario') return t('{actor} ha hecho propietario del grupo a {sujeto}.', { actor: nombreDe(s.actor), sujeto: nombreDe(s.sujeto) })
  if (ev === 'rechazo') return t('{nombre} ha rechazado la invitación al grupo.', { nombre: nombreDe(s.sujeto || s.actor) })
  if (ev === 'invitacion-partida') return t('{actor} ha invitado a una partida: {titulo}', { actor: nombreDe(s.actor), titulo: String(s.titulo || t('Partida')) })
  if (ev === 'edicion') {
    const campos = Array.isArray(s.campos) ? s.campos : []
    const actor = nombreDe(s.actor)
    if (!campos.length) return t('{actor} ha modificado el grupo.', { actor })
    const partes = []
    for (const c of campos) {
      if (c.campo === 'nombre') partes.push(t('el nombre a «{valor}»', { valor: String(c.despues || '') }))
      else if (c.campo === 'descripcion') partes.push(t('la descripción'))
      else if (c.campo === 'icono') partes.push(t('el icono'))
      else if (c.campo === 'fondo') partes.push(t('el fondo'))
      else partes.push(t('otros detalles'))
    }
    return t('{actor} ha cambiado {partes} del grupo.', { actor, partes: partes.join(', ') })
  }
  return ''
}

export async function crearGrupo(nombre, invitados = [], datos = {}) {
  const id = idNuevo()
  const clave = crypto.getRandomValues(new Uint8Array(32))
  const mi = miDireccion()
  const doc = {
    v: 1,
    id,
    nombre: String(nombre || '').trim().slice(0, 80) || t('Grupo'),
    descripcion: String(datos.descripcion || '').trim().slice(0, 400),
    fondo: esFondoPerfilValido(datos.fondo) ? String(datos.fondo) : FONDO_PERFIL_DEFECTO,
    fondoImagen: esFondoImagenValido(datos.fondoImagen) ? String(datos.fondoImagen) : FONDO_IMAGEN_DEFECTO,
    icono: String(datos.icono || '').slice(0, 8),
    creador: mi,
    miembros: [mi],
    invitaciones: [],
    llaves: [await cifrarParaConFirma(mi, clave)],
    creado: new Date().toISOString(),
  }
  await escribirJson('servidor', `${RAIZ}/${id}.json`, doc)
  let actual = normalizarGrupo(doc)
  try { await enviarSistemaGrupo(id, 'creado', {}, normalizarGrupo(doc), clave) } catch (e) { /* sin mensaje de sistema */ }
  for (const d of invitados) {
    try { actual = await invitarAGrupo(actual, d) } catch (e) { /* se ignora quien no se pueda invitar */ }
  }
  return actual
}

export async function leerGrupo(id) {
  const doc = await leerPublicoJson(almacenIndice(), `${RAIZ}/${id}.json`)
  if (!doc || !doc.id) return null
  return normalizarGrupo(doc)
}

export async function listarTodosGrupos() {
  const items = await listarPublico(almacenIndice(), RAIZ)
  const docs = []
  for (const nombre of Object.keys(items || {})) {
    if (!nombre.endsWith('.json')) continue
    try {
      const doc = await leerPublicoJson(almacenIndice(), `${RAIZ}/${nombre}`)
      const g = normalizarGrupo(doc)
      if (g) docs.push(g)
    } catch (e) { /* ficha ilegible */ }
  }
  docs.sort((a, b) => String(b.creado || '').localeCompare(String(a.creado || '')))
  return docs
}

export async function listarMisGrupos() {
  const mi = miDireccion()
  const todos = await listarTodosGrupos()
  return todos.filter((g) => g.miembros.includes(mi))
}

export async function claveDeGrupo(doc) {
  const mi = miDireccion()
  const env = (doc.llaves || []).find((e) => String(e.para || '').toLowerCase() === mi && e.de)
  if (!env) throw new Error(t('No tienes la clave de este grupo.'))
  return descifrarSobre(env)
}

// Clave actual y claves anteriores que me correspondan (para leer el historial
// tras cambiar la clave del grupo).
export async function clavesDeGrupo(doc) {
  const mi = miDireccion()
  const out = []
  const envs = [doc.llaves || [], ...(doc.llavesAnteriores || [])]
  for (const arr of envs) {
    const env = (arr || []).find((e) => String(e.para || '').toLowerCase() === mi && e.de)
    if (!env) continue
    try { out.push(await descifrarSobre(env)) } catch (e) { /* sobre ilegible */ }
  }
  return out
}

async function envolverClavePara(direcciones, clave) {
  const out = []
  for (const d of direcciones) {
    out.push(await cifrarParaConFirma(d, clave))
  }
  return out
}

// Cambia la clave del grupo: la persona que sale o es expulsada deja de tener
// sobre con la clave nueva; el resto de miembros (y quienes esperan invitación)
// reciben la clave nueva. La clave anterior se guarda envuelta solo para los
// miembros que se quedan, para que puedan seguir leyendo el historial.
async function rotarClave(doc, miembrosNuevos) {
  const mi = miDireccion()
  const claveActual = await claveDeGrupo(doc)
  const restantes = [...new Set(miembrosNuevos.map((d) => String(d).toLowerCase()).filter((d) => d && d !== mi))]
  const anteriores = []
  for (const arr of (doc.llavesAnteriores || [])) {
    const filtrados = (arr || []).filter((e) => miembrosNuevos.includes(String(e.para || '').toLowerCase()))
    if (filtrados.length) anteriores.push(filtrados)
  }
  if (miembrosNuevos.includes(mi)) {
    // También necesito la clave anterior si me quedo en el grupo.
    const conmigo = [...new Set([mi, ...restantes])]
    anteriores.push(await envolverClavePara(conmigo, claveActual))
  } else if (restantes.length) {
    anteriores.push(await envolverClavePara(restantes, claveActual))
  }
  const claveNueva = crypto.getRandomValues(new Uint8Array(32))
  const pendientes = (doc.invitaciones || []).map((i) => String(i.para || '').toLowerCase()).filter(Boolean)
  const destinatarios = [...new Set([...miembrosNuevos, ...pendientes])]
  const llaves = await envolverClavePara(destinatarios, claveNueva)
  return { llaves, llavesAnteriores: anteriores, claveNueva }
}

// Invita a una persona (cualquiera con cuenta remoteStorage) al grupo. Cualquier
// miembro puede invitar. La clave le queda envuelta hasta que acepte.
export async function invitarAGrupo(doc, direccion) {
  if (!doc || !doc.id) throw new Error(t('Este grupo no existe.'))
  const mi = miDireccion()
  const d = String(direccion || '').trim().toLowerCase()
  if (!RE_DIRECCION.test(d)) throw new Error(t('Escribe la dirección como usuario@servidor.'))
  const actual = normalizarGrupo(await leerGrupo(doc.id)) || normalizarGrupo(doc)
  if (!actual.miembros.includes(mi)) throw new Error(t('No perteneces a este grupo.'))
  if (actual.miembros.includes(d)) throw new Error(t('Ya está en el grupo.'))
  if (actual.invitaciones.some((i) => i.para === d)) throw new Error(t('Ya está invitado.'))
  const clave = await claveDeGrupo(actual)
  const env = await cifrarParaConFirma(d, clave)
  const nuevo = {
    ...actual,
    llaves: [...actual.llaves, env],
    invitaciones: [...actual.invitaciones, { para: d, de: mi, fecha: new Date().toISOString() }],
  }
  await escribirJson('servidor', `${RAIZ}/${actual.id}.json`, nuevo)
  try { await enviarSistemaGrupo(actual.id, 'invitacion', { sujeto: d, actor: mi }, nuevo, clave) } catch (e) { /* sin mensaje de sistema */ }
  return nuevo
}

export async function aceptarInvitacionGrupo(id) {
  const mi = miDireccion()
  const doc = await leerGrupo(id)
  if (!doc) throw new Error(t('Este grupo no existe.'))
  if (!doc.invitaciones.some((i) => i.para === mi)) throw new Error(t('No tienes invitación a este grupo.'))
  const miembros = doc.miembros.includes(mi) ? doc.miembros : [...doc.miembros, mi]
  const nuevo = {
    ...doc,
    miembros,
    invitaciones: doc.invitaciones.filter((i) => i.para !== mi),
  }
  await escribirJson('servidor', `${RAIZ}/${doc.id}.json`, nuevo)
  try {
    const clave = await claveDeGrupo(nuevo)
    await enviarSistemaGrupo(doc.id, 'entrada', { sujeto: mi, actor: mi }, nuevo, clave)
  } catch (e) { /* sin mensaje de sistema */ }
  return nuevo
}

export async function rechazarInvitacionGrupo(id) {
  const mi = miDireccion()
  const doc = await leerGrupo(id)
  if (!doc) throw new Error(t('Este grupo no existe.'))
  try {
    const clave = await claveDeGrupo(doc)
    await enviarSistemaGrupo(doc.id, 'rechazo', { sujeto: mi, actor: mi }, doc, clave)
  } catch (e) { /* sin mensaje de sistema */ }
  const nuevo = {
    ...doc,
    invitaciones: doc.invitaciones.filter((i) => i.para !== mi),
    llaves: (doc.llaves || []).filter((e) => String(e.para || '').toLowerCase() !== mi),
  }
  await escribirJson('servidor', `${RAIZ}/${doc.id}.json`, nuevo)
  return nuevo
}

export async function salirDelGrupo(id, nuevoCreador = '') {
  const mi = miDireccion()
  const doc = await leerGrupo(id)
  if (!doc) throw new Error(t('Este grupo no existe.'))
  if (!doc.miembros.includes(mi)) throw new Error(t('No perteneces a este grupo.'))
  const restantes = doc.miembros.filter((d) => d !== mi)
  if (!restantes.length) {
    // No queda nadie: se borra el grupo.
    await borrarGrupo(id)
    return null
  }
  let creador = doc.creador
  if (doc.creador === mi) {
    const nuevo = String(nuevoCreador || '').toLowerCase()
    if (!nuevo || !restantes.includes(nuevo)) {
      throw new Error(t('Elige quién será el nuevo creador antes de abandonar el grupo.'))
    }
    creador = nuevo
  }
  const miembrosNuevos = restantes
  const invitacionesNuevas = (doc.invitaciones || []).filter((i) => i.para !== mi)
  const conNuevo = { ...doc, creador, miembros: miembrosNuevos, invitaciones: invitacionesNuevas }
  const { llaves, llavesAnteriores, claveNueva } = await rotarClave(conNuevo, miembrosNuevos)
  const salida = {
    ...conNuevo,
    llaves,
    llavesAnteriores,
    actualizado: new Date().toISOString(),
  }
  await escribirJson('servidor', `${RAIZ}/${doc.id}.json`, salida)
  try { await enviarSistemaGrupo(doc.id, 'salida', { sujeto: mi, actor: mi }, salida, claveNueva) } catch (e) { /* sin mensaje de sistema */ }
  return salida
}

export async function expulsarDeGrupo(id, direccion) {
  const mi = miDireccion()
  const doc = await leerGrupo(id)
  if (!doc) throw new Error(t('Este grupo no existe.'))
  if (doc.creador !== mi) throw new Error(t('Solo el creador puede echar a miembros.'))
  const d = String(direccion || '').trim().toLowerCase()
  if (!d) throw new Error(t('Esa persona no está en el grupo.'))
  if (d === mi) throw new Error(t('Para salir tú, abandona el grupo.'))
  if (!doc.miembros.includes(d)) throw new Error(t('Esa persona no está en el grupo.'))
  const miembrosNuevos = doc.miembros.filter((x) => x !== d)
  const invitacionesNuevas = (doc.invitaciones || []).filter((i) => i.para !== d)
  const conCambios = { ...doc, miembros: miembrosNuevos, invitaciones: invitacionesNuevas }
  const { llaves, llavesAnteriores, claveNueva } = await rotarClave(conCambios, miembrosNuevos)
  const nuevo = {
    ...conCambios,
    llaves,
    llavesAnteriores,
    actualizado: new Date().toISOString(),
  }
  await escribirJson('servidor', `${RAIZ}/${doc.id}.json`, nuevo)
  try { await enviarSistemaGrupo(doc.id, 'expulsion', { sujeto: d, actor: mi }, nuevo, claveNueva) } catch (e) { /* sin mensaje de sistema */ }
  try {
    await notificarEventoGrupo([d], { tipo: 'grupo-expulsion', actor: mi, grupoId: doc.id, titulo: doc.nombre || t('Grupo') })
  } catch (e) { /* sin evento */ }
  return nuevo
}

export async function asignarCreadorGrupo(id, direccion) {
  const mi = miDireccion()
  const doc = await leerGrupo(id)
  if (!doc) throw new Error(t('Este grupo no existe.'))
  if (doc.creador !== mi) throw new Error(t('Solo el creador puede asignar otro creador.'))
  const d = String(direccion || '').trim().toLowerCase()
  if (!d || !doc.miembros.includes(d) || d === mi) throw new Error(t('Elige a otro miembro del grupo.'))
  const nuevo = { ...doc, creador: d, actualizado: new Date().toISOString() }
  await escribirJson('servidor', `${RAIZ}/${doc.id}.json`, nuevo)
  try {
    const clave = await claveDeGrupo(nuevo)
    await enviarSistemaGrupo(doc.id, 'propietario', { sujeto: d, actor: mi }, nuevo, clave)
  } catch (e) { /* sin mensaje de sistema */ }
  try {
    const destinos = (nuevo.miembros || []).filter((x) => x !== mi)
    await notificarEventoGrupo(destinos, { tipo: 'grupo-propietario', actor: mi, grupoId: doc.id, titulo: doc.nombre || t('Grupo'), sujeto: d })
  } catch (e) { /* sin evento */ }
  return nuevo
}

export async function borrarGrupo(id) {
  const mi = miDireccion()
  const doc = await leerGrupo(id)
  if (!doc) throw new Error(t('Este grupo no existe.'))
  if (doc.creador !== mi) throw new Error(t('Solo el creador puede borrar el grupo.'))
  try {
    const destinos = (doc.miembros || []).filter((x) => x !== mi)
    await notificarEventoGrupo(destinos, { tipo: 'grupo-eliminado', actor: mi, grupoId: doc.id, titulo: doc.nombre || t('Grupo') })
  } catch (e) { /* sin evento */ }
  try {
    const items = await listarPublico(almacenIndice(), `${RAIZ}/${doc.id}/mensajes`)
    for (const nombre of Object.keys(items || {})) {
      if (!nombre.endsWith('.json')) continue
      try { await borrar('servidor', `${RAIZ}/${doc.id}/mensajes/${nombre}`) } catch (e) { /* nada */ }
    }
  } catch (e) { /* sin carpeta de mensajes */ }
  await borrar('servidor', `${RAIZ}/${doc.id}.json`)
  return true
}

export async function actualizarGrupo(id, campos = {}) {
  const mi = miDireccion()
  const doc = await leerGrupo(id)
  if (!doc || !doc.miembros.includes(mi)) throw new Error(t('No perteneces a este grupo.'))
  const nuevo = {
    ...doc,
    nombre: campos.nombre !== undefined ? (String(campos.nombre || '').trim().slice(0, 80) || doc.nombre) : doc.nombre,
    descripcion: campos.descripcion !== undefined ? String(campos.descripcion || '').trim().slice(0, 400) : doc.descripcion,
    fondo: campos.fondo !== undefined && esFondoPerfilValido(campos.fondo) ? String(campos.fondo) : doc.fondo,
    fondoImagen: campos.fondoImagen !== undefined && esFondoImagenValido(campos.fondoImagen) ? String(campos.fondoImagen) : doc.fondoImagen,
    icono: campos.icono !== undefined ? String(campos.icono || '').slice(0, 8) : doc.icono,
    actualizado: new Date().toISOString(),
  }
  const cambios = []
  if (nuevo.nombre !== doc.nombre) cambios.push({ campo: 'nombre', antes: doc.nombre, despues: nuevo.nombre })
  if (nuevo.descripcion !== doc.descripcion) cambios.push({ campo: 'descripcion', antes: doc.descripcion, despues: nuevo.descripcion })
  if (nuevo.icono !== doc.icono) cambios.push({ campo: 'icono', antes: doc.icono, despues: nuevo.icono })
  if (nuevo.fondo !== doc.fondo || nuevo.fondoImagen !== doc.fondoImagen) cambios.push({ campo: 'fondo' })
  await escribirJson('servidor', `${RAIZ}/${doc.id}.json`, nuevo)
  if (cambios.length) {
    try {
      const clave = await claveDeGrupo(nuevo)
      await enviarSistemaGrupo(doc.id, 'edicion', { actor: mi, campos: cambios }, nuevo, clave)
    } catch (e) { /* sin mensaje de sistema */ }
  }
  return nuevo
}

export async function enviarMensajeGrupo(id, texto, doc, extra = null) {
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
  const contenido = {
    v: 1,
    grupo: id,
    autor,
    texto: limpio.slice(0, 2000),
    enviado,
    ...(extra && typeof extra === 'object' ? { tipo: String(extra.tipo || ''), invitacion: extra.invitacion || null } : {}),
  }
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
  const claves = await clavesDeGrupo(doc)
  if (!claves.length) return []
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
      const ok = await verificar(autor, `${id}|${autor}|${m.enviado}|${m.iv}|${m.datos}`, m.firma)
      if (!ok) continue
      let contenido = null
      for (const clave of claves) {
        try {
          const claro = await descifrarBloque(clave, { iv: m.iv, datos: m.datos }, aadGrupo(id))
          contenido = JSON.parse(new TextDecoder().decode(claro))
          break
        } catch (e) { /* probar con la siguiente clave */ }
      }
      if (!contenido) continue
      const tipo = String(contenido.tipo || '')
      const esSistema = tipo === 'sistema' || (contenido.sistema && typeof contenido.sistema === 'object')
      if (!miembros.has(autor) && !esSistema) continue
      out.push({
        id: nombre,
        autor: String(contenido.autor || autor).toLowerCase(),
        texto: String(contenido.texto || ''),
        enviado: String(contenido.enviado || m.enviado || ''),
        mio: autor === mi,
        ...(contenido.tipo ? { tipo } : {}),
        ...(contenido.invitacion && typeof contenido.invitacion === 'object' ? { invitacion: contenido.invitacion } : {}),
        ...(contenido.sistema && typeof contenido.sistema === 'object' ? { sistema: contenido.sistema } : {}),
      })
    } catch (e) { /* mensaje ilegible */ }
  }
  out.sort((a, b) => String(a.enviado).localeCompare(String(b.enviado)))
  return out
}


// Texto legible de una invitación a partida para el chat de un grupo.
export function textoInvitacionPartida(partida, cuando = '') {
  const partes = [`🎲 ${t('Invitación a partida')}: ${String(partida?.titulo || t('Partida'))}`]
  if (cuando) partes.push(String(cuando))
  if (partida?.lugar) partes.push(String(partida.lugar))
  return partes.join('\n')
}
