import { escribirJson } from './rs.js'
import { asegurarIdentidad, cifrarBloque, descifrarBloque } from './claves.js'
import { leerPublicoJson, listarPublico } from './publico.js'
import { claveUsuario } from './partidas.js'

// Mensajes 1 a 1 entre jugadores. La clave sale de ECDH entre mi clave privada y
// la pública de la otra persona (AES-GCM derivado). Cada mensaje va cifrado en la
// parte pública del almacén de quien lo escribe, en una carpeta con la huella del
// destinatario; así solo el destinatario (o quien escribe) lo puede descifrar y
// el autor es el dueño del almacén donde está.

const RUTA = 'public/playgamic/mensajes'

const par = (a, b) => [a, b].sort().join('|')
const cacheClaves = new Map()

async function clavePar(otro) {
  const id = await asegurarIdentidad()
  const mi = id.direccion
  const d = String(otro || '').toLowerCase()
  const k = par(mi, d)
  if (cacheClaves.has(k)) return cacheClaves.get(k)
  const tarjeta = await leerPublicoJson(d, 'public/playgamic/jugador.json')
  const jwk = tarjeta && tarjeta.clavePublica && tarjeta.clavePublica.cifrado
  if (!jwk) throw new Error(`${d} todavía no tiene clave pública (tiene que abrir Playgamic con su cuenta).`)
  const jwkPub = { ...jwk }
  delete jwkPub.key_ops
  const jwkPriv = { ...id.privada.cifrado }
  delete jwkPriv.key_ops
  const suPub = await crypto.subtle.importKey('jwk', jwkPub, { name: 'ECDH', namedCurve: 'P-256' }, false, [])
  const miPriv = await crypto.subtle.importKey('jwk', jwkPriv, { name: 'ECDH', namedCurve: 'P-256' }, false, ['deriveBits'])
  const bits = await crypto.subtle.deriveBits({ name: 'ECDH', public: suPub }, miPriv, 256)
  const bytes = new Uint8Array(bits)
  cacheClaves.set(k, bytes)
  return bytes
}

export async function enviarMensaje(otro, texto) {
  const id = await asegurarIdentidad()
  const mi = id.direccion
  const d = String(otro || '').trim().toLowerCase()
  const t = String(texto || '').trim()
  if (!t) throw new Error('Escribe un mensaje.')
  if (!d.includes('@')) throw new Error('Destinatario no válido.')
  const bytes = await clavePar(d)
  const contenido = { v: 1, de: mi, para: d, texto: t, enviado: new Date().toISOString() }
  const bloque = await cifrarBloque(bytes, new TextEncoder().encode(JSON.stringify(contenido)), `playgamic:dm:${par(mi, d)}`)
  const archivo = `m-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}.json`
  await escribirJson('usuario', `${RUTA}/${claveUsuario(d)}/${archivo}`, { v: 1, tipo: 'mensaje', ...bloque })
  // Puntero en el indexador para que el destinatario descubra el remitente
  // y pueda recibir avisos sin conocer de antemano quién le escribe.
  try {
    await escribirJson('servidor', `public/playgamic/avisos/${claveUsuario(d)}/${claveUsuario(mi)}.json`, {
      v: 1, de: mi, para: d, enviado: contenido.enviado,
    })
  } catch (e) { /* sin permiso del indexador: el mensaje ya está enviado */ }
  return { ...contenido, mio: true }
}

async function leerBuzon(dueno, carpetaDe) {
  const items = await listarPublico(dueno, `${RUTA}/${carpetaDe}`)
  const out = []
  for (const nombre of Object.keys(items)) {
    if (!nombre.endsWith('.json')) continue
    const doc = await leerPublicoJson(dueno, `${RUTA}/${carpetaDe}/${nombre}`)
    if (doc && doc.iv && doc.datos) out.push(doc)
  }
  return out
}

export async function cargarConversacion(otro) {
  const id = await asegurarIdentidad()
  const mi = id.direccion
  const d = String(otro || '').toLowerCase()
  const bytes = await clavePar(d)
  const aad = `playgamic:dm:${par(mi, d)}`
  const docs = [...(await leerBuzon(d, claveUsuario(mi))), ...(await leerBuzon(mi, claveUsuario(d)))]
  const lista = []
  for (const doc of docs) {
    try {
      const claro = await descifrarBloque(bytes, doc, aad)
      const m = JSON.parse(new TextDecoder().decode(claro))
      m.mio = String(m.de || '').toLowerCase() === mi
      lista.push(m)
    } catch (e) { /* mensaje no descifrable o de otra conversación */ }
  }
  lista.sort((a, b) => String(a.enviado).localeCompare(String(b.enviado)))
  return lista
}
