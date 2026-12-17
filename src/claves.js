import { rs, leerJson, escribirJson } from './rs.js'
import { leerJugador, guardarJugador, leerPublicoJson } from './publico.js'

// Identidad de cada persona en Playgamic: par de claves ECDH (para envolver
// claves secretas hacia otra persona) + ECDSA (para firmar sobres y mensajes).
// La privada vive en la parte privada de su almacén (playgamic/claves/identidad.json);
// la pública se publica en su tarjeta pública (public/playgamic/jugador.json).

export const RUTA_IDENTIDAD = 'playgamic/claves/identidad.json'
const RUTA_JUGADOR = 'public/playgamic/jugador.json'

let identidad = null

const enc = new TextEncoder()
const dec = new TextDecoder()

export function b64url(bytes) {
  const b = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes)
  let s = ''
  for (const x of b) s += String.fromCharCode(x)
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

export function deB64url(texto) {
  const s = String(texto || '').replace(/-/g, '+').replace(/_/g, '/')
  const pad = s.length % 4 ? '='.repeat(4 - (s.length % 4)) : ''
  const bin = atob(s + pad)
  const out = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i)
  return out
}

export async function huella(texto) {
  const h = await crypto.subtle.digest('SHA-256', enc.encode(String(texto)))
  return b64url(new Uint8Array(h))
}

export function algFirma() {
  return { name: 'ECDSA', namedCurve: 'P-256' }
}

async function leerJugadorCrudo(direccion) {
  const d = String(direccion || '').trim().toLowerCase()
  try {
    // Sin caché: las claves pueden aparecer después de la primera visita.
    return await leerPublicoJson(d, RUTA_JUGADOR)
  } catch (e) {
    return null
  }
}

function publicaDesdePrivada(jwk) {
  const copia = { ...jwk }
  delete copia.d
  delete copia.key_ops
  copia.ext = true
  return copia
}

async function firmarTexto(texto) {
  const id = await asegurarIdentidad()
  const priv = await crypto.subtle.importKey('jwk', id.privada.firma, algFirma(), false, ['sign'])
  const firma = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, priv, enc.encode(texto))
  return b64url(new Uint8Array(firma))
}

async function verificarFirma(direccion, texto, firmaB64) {
  const tarjeta = await leerJugadorCrudo(direccion)
  const jwk = tarjeta && tarjeta.clavePublica && tarjeta.clavePublica.firma
  if (!jwk) return false
  try {
    const pub = await crypto.subtle.importKey('jwk', jwk, algFirma(), false, ['verify'])
    const ok = await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, pub, deB64url(firmaB64), enc.encode(texto))
    return Boolean(ok)
  } catch (e) {
    return false
  }
}

// Devuelve (y crea si hace falta) la identidad de la persona conectada.
export async function asegurarIdentidad() {
  if (!rs.almacenes.usuario?.token) throw new Error('Conecta tu almacén para usar claves.')
  const direccion = String(rs.almacenes.usuario.direccion || '').toLowerCase()
  if (identidad && identidad.direccion === direccion) return identidad

  let documento = null
  try {
    const r = await leerJson('usuario', RUTA_IDENTIDAD)
    documento = r.documento
  } catch (e) { /* no existe todavía */ }

  let nueva = false
  if (!documento || !documento.privada || !documento.privada.cifrado || !documento.privada.firma) {
    const cifrado = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveKey', 'deriveBits'])
    const firma = await crypto.subtle.generateKey(algFirma(), true, ['sign', 'verify'])
    documento = {
      v: 1,
      direccion,
      creada: new Date().toISOString(),
      privada: {
        cifrado: await crypto.subtle.exportKey('jwk', cifrado.privateKey),
        firma: await crypto.subtle.exportKey('jwk', firma.privateKey),
      },
      publica: {
        cifrado: await crypto.subtle.exportKey('jwk', cifrado.publicKey),
        firma: await crypto.subtle.exportKey('jwk', firma.publicKey),
      },
    }
    await escribirJson('usuario', RUTA_IDENTIDAD, documento)
    nueva = true
  }

  if (!documento.publica) {
    documento.publica = {
      cifrado: publicaDesdePrivada(documento.privada.cifrado),
      firma: publicaDesdePrivada(documento.privada.firma),
    }
    await escribirJson('usuario', RUTA_IDENTIDAD, documento)
  }

  identidad = {
    direccion,
    privada: documento.privada,
    publica: documento.publica,
  }

  // Asegurarse de que la clave pública está en la tarjeta pública.
  const tarjeta = await leerJugadorCrudo(direccion)
  const publicada = tarjeta && tarjeta.clavePublica
  if (!publicada || JSON.stringify(publicada.cifrado) !== JSON.stringify(documento.publica.cifrado)) {
    const base = (await leerJugador()) || { v: 2, nombre: '', ciudad: '' }
    await guardarJugador({
      ...base,
      v: 2,
      clavePublica: {
        alg: 'ECDH-P256/ECDSA-P256',
        cifrado: documento.publica.cifrado,
        firma: documento.publica.firma,
      },
    })
  }
  return identidad
}

export function olvidarIdentidad() {
  identidad = null
}

// Cifra datos cortos (la clave de una partida) con AES-GCM.
export async function cifrarBloque(claveBytes, bytes, aad) {
  const k = await crypto.subtle.importKey('raw', claveBytes, { name: 'AES-GCM' }, false, ['encrypt'])
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const datos = new Uint8Array(
    await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: aad ? enc.encode(aad) : undefined }, k, bytes)
  )
  return { alg: 'A256GCM', iv: b64url(iv), datos: b64url(datos) }
}

export async function descifrarBloque(claveBytes, bloque, aad) {
  const k = await crypto.subtle.importKey('raw', claveBytes, { name: 'AES-GCM' }, false, ['decrypt'])
  const claro = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: deB64url(bloque.iv), additionalData: aad ? enc.encode(aad) : undefined },
    k,
    deB64url(bloque.datos)
  )
  return new Uint8Array(claro)
}

export async function cifrarJson(claveBytes, objeto, aad) {
  return cifrarBloque(claveBytes, enc.encode(JSON.stringify(objeto)), aad)
}

export async function descifrarJson(claveBytes, bloque, aad) {
  const bytes = await descifrarBloque(claveBytes, bloque, aad)
  return JSON.parse(dec.decode(bytes))
}

// Cifra un secreto (clave de partida) para una persona usando su clave pública
// ECDH: solo su clave privada lo abre. Va firmado por quien lo envía.
export async function cifrarParaConFirma(paraDireccion, claveBytes) {
  const id = await asegurarIdentidad()
  const destino = String(paraDireccion || '').trim().toLowerCase()
  const tarjeta = await leerJugadorCrudo(destino)
  const jwk = tarjeta && tarjeta.clavePublica && tarjeta.clavePublica.cifrado
  if (!jwk) {
    throw new Error(`${destino} todavía no ha abierto Playgamic con su cuenta (no tiene clave pública publicada).`)
  }
  const suPub = await crypto.subtle.importKey('jwk', jwk, { name: 'ECDH', namedCurve: 'P-256' }, false, [])
  const miPriv = await crypto.subtle.importKey('jwk', id.privada.cifrado, { name: 'ECDH', namedCurve: 'P-256' }, false, ['deriveKey'])
  const aes = await crypto.subtle.deriveKey(
    { name: 'ECDH', public: suPub },
    miPriv,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt']
  )
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const datos = new Uint8Array(
    await crypto.subtle.encrypt(
      { name: 'AES-GCM', iv, additionalData: enc.encode(`playgamic:clave:${id.direccion}>${destino}`) },
      aes,
      claveBytes
    )
  )
  const sobre = { alg: 'ECDH-P256+A256GCM', iv: b64url(iv), datos: b64url(datos) }
  sobre.firma = await firmarTexto(`${id.direccion}|${destino}|${sobre.alg}|${sobre.iv}|${sobre.datos}`)
  return { de: id.direccion, para: destino, sobre }
}

// Abre un sobre cifrado para mí (comprueba firma del remitente y descifra).
export async function descifrarSobre(envuelto) {
  if (!envuelto || !envuelto.sobre || !envuelto.de || !envuelto.para) {
    throw new Error('Sobre de clave incompleto.')
  }
  const id = await asegurarIdentidad()
  const de = String(envuelto.de).toLowerCase()
  const para = String(envuelto.para).toLowerCase()
  if (para !== id.direccion) throw new Error('Este sobre no es para ti.')
  const s = envuelto.sobre
  const ok = await verificarFirma(de, `${de}|${para}|${s.alg}|${s.iv}|${s.datos}`, s.firma)
  if (!ok) throw new Error(`La firma de ${de} en el sobre no es válida.`)
  const tarjeta = await leerJugadorCrudo(de)
  const jwk = tarjeta && tarjeta.clavePublica && tarjeta.clavePublica.cifrado
  if (!jwk) throw new Error(`${de} no tiene clave pública publicada.`)
  const suPub = await crypto.subtle.importKey('jwk', jwk, { name: 'ECDH', namedCurve: 'P-256' }, false, [])
  const miPriv = await crypto.subtle.importKey('jwk', id.privada.cifrado, { name: 'ECDH', namedCurve: 'P-256' }, false, ['deriveKey'])
  const aes = await crypto.subtle.deriveKey(
    { name: 'ECDH', public: suPub },
    miPriv,
    { name: 'AES-GCM', length: 256 },
    false,
    ['decrypt']
  )
  const claro = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: deB64url(s.iv), additionalData: enc.encode(`playgamic:clave:${de}>${para}`) },
    aes,
    deB64url(s.datos)
  )
  return new Uint8Array(claro)
}

// Firma un texto cualquiera (mensajes de chat, etc.) con mi clave de firma.
export async function firmar(texto) {
  return firmarTexto(texto)
}

export async function verificar(direccion, texto, firmaB64) {
  return verificarFirma(direccion, texto, firmaB64)
}
