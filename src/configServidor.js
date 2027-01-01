import { rs, leerTexto, escribirJson, SERVIDOR_BASE } from './rs.js'

// Configuración compartida del servidor (indexador), en la parte pública de su almacén:
// - public/playgamic/config/bgg.json → token de BoardGameGeek.
// Se lee SIN token (public/ es de lectura anónima). Escribir en ella exige un token con
// permiso de escritura en el almacén del servidor: lo decide el servidor, no una lista de
// administradores en la app. El scope playgamic:rw ya cubre playgamic/ y public/playgamic/.

const RAIZ = 'public/playgamic/config'
export const RUTA_BGG_CONFIG = `${RAIZ}/bgg.json`
const RUTAS_BGG_ANTIGUAS = ['playgamic-config/bgg.json', 'playgamic/bgg.json']

function hrefServidor() {
  const guardado = String(rs.almacenes.servidor?.href || '').replace(/\/+$/, '')
  return guardado || `https://${SERVIDOR_BASE}/storage/playgamic`
}

/** ¿El permiso guardado del almacén del servidor permite escribir en su módulo playgamic? */
export function scopeEscribeConfig(scope = rs.almacenes.servidor?.scope) {
  const texto = ` ${String(scope || '').toLowerCase()} `
  /* Cuenta propia con @playgamic/playgamic:rw (servidor combinado), o token estándar
     playgamic:rw cuando el almacén del servidor es directamente la dirección playgamic@… */
  if (/\s@playgamic\/playgamic:(?:rw|w)\s/.test(texto)) return true
  const direccion = String(rs.almacenes.servidor?.direccion || '').toLowerCase()
  return direccion.startsWith('playgamic@') && /\splaygamic:(?:rw|w)\s/.test(texto)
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
  /* Primero la pública, sin token: así la app lee el token de BGG aunque no haya sesión */
  try {
    const r = await fetch(`${hrefServidor()}/${RUTA_BGG_CONFIG}`, { cache: 'no-store' })
    if (r.ok) {
      const texto = await r.text()
      if (texto && texto.trim()) return texto
    }
  } catch (e) { /* sin red o sin público */ }
  /* Respaldo: rutas antiguas (playgamic-config/ y playgamic/) con el token guardado */
  for (const ruta of RUTAS_BGG_ANTIGUAS) {
    try {
      const texto = await leerTexto('servidor', ruta)
      if (texto && String(texto).trim()) return texto
    } catch (e) { /* siguiente */ }
  }
  return ''
}

export async function guardarTokenBgg(token) {
  const limpio = String(token || '').trim().replace(/^Bearer\s+/i, '').trim()
  if (!limpio) throw new Error('El token de BGG está vacío.')
  await escribirJson('servidor', RUTA_BGG_CONFIG, { v: 1, token: limpio })
  return limpio
}
