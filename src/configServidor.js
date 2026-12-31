import { rs, leerTexto, escribirJson } from './rs.js'

// Configuración compartida del servidor (indexador), en su almacén:
// - playgamic-config/bgg.json      → token de BoardGameGeek.
// - playgamic-config/admins.json   → administradores (lectura/escritura).
// Los usuarios normales piden el scope @playgamic/playgamic-config:r; los
// administradores, @playgamic/playgamic-config:rw.

const RAIZ = 'playgamic-config'
export const RUTA_BGG_CONFIG = `${RAIZ}/bgg.json`
export const RUTA_ADMINS_CONFIG = `${RAIZ}/admins.json`
const RUTA_BGG_ANTIGUA = 'playgamic/bgg.json'
const RE_DIRECCION = /^[a-z0-9._+-]+@[a-z0-9.-]+$/

export function scopeEscribeConfig(scope = rs.almacenes.servidor?.scope) {
  return String(scope || '')
    .split(/[\s,]+/)
    .some((parte) => parte.toLowerCase().includes('playgamic-config:rw'))
}

export function puedeEscribirConfig() {
  return scopeEscribeConfig()
}

export function extraerTokenConfig(texto) {
  if (!texto) return ''
  const limpio = String(texto).replace(/^\uFEFF/, '').trim()
  if (!limpio) return ''
  let valor = limpio
  try {
    const doc = JSON.parse(limpio)
    valor = String(
      (doc && (doc.token || doc.access_token || doc.api_key || doc.key || doc.valor)) || ''
    ).trim()
  } catch (e) {
    valor = limpio.replace(/^Bearer\s+/i, '').trim()
  }
  return valor.replace(/^Bearer\s+/i, '').trim()
}

export async function leerTextoBgg() {
  try {
    const nuevo = await leerTexto('servidor', RUTA_BGG_CONFIG)
    if (nuevo && String(nuevo).trim()) return nuevo
  } catch (e) { /* sin configuración nueva */ }
  try {
    return await leerTexto('servidor', RUTA_BGG_ANTIGUA)
  } catch (e) {
    return ''
  }
}

export function normalizarAdmins(doc) {
  const lista = Array.isArray(doc) ? doc : (Array.isArray(doc?.admins) ? doc.admins : [])
  const out = []
  for (const x of lista) {
    const d = String(x || '').trim().toLowerCase()
    if (!RE_DIRECCION.test(d) || out.includes(d)) continue
    out.push(d)
  }
  return out
}

export async function leerAdmins() {
  try {
    const texto = await leerTexto('servidor', RUTA_ADMINS_CONFIG)
    if (!texto) return []
    return normalizarAdmins(JSON.parse(String(texto).replace(/^\uFEFF/, '')))
  } catch (e) {
    return []
  }
}

export async function guardarAdmins(admins) {
  const lista = normalizarAdmins(admins)
  await escribirJson('servidor', RUTA_ADMINS_CONFIG, { v: 1, admins: lista })
  return lista
}

export async function guardarTokenBgg(token) {
  const limpio = String(token || '').trim().replace(/^Bearer\s+/i, '').trim()
  if (!limpio) throw new Error('El token de BGG está vacío.')
  await escribirJson('servidor', RUTA_BGG_CONFIG, { v: 1, token: limpio })
  return limpio
}
