import { rs, leerTexto } from './rs.js'
import { t } from './i18n.js'

// Configuración compartida del servidor en el almacén playgamic+config:
// - playgamic-config/bgg.json     → token de BoardGameGeek.
// Los usuarios normales leen con @playgamic+config/playgamic-config:r.
// Los administradores piden además @playgamic+config/playgamic-config:rw.

export const DESTINO_CONFIG = 'playgamic+config'
export const RUTA_CONFIG = 'playgamic-config'
export const RUTA_BGG_CONFIG = `${RUTA_CONFIG}/bgg.json`
const RUTA_BGG_ANTIGUA = 'playgamic/bgg.json'

export function configHref() {
  return String(rs.almacenes.servidor?.configHref || '').replace(/\/+$/, '')
}

export function escribeConfig(scope = rs.almacenes.servidor?.scope) {
  return String(scope || '')
    .split(/[\s,]+/)
    .some((p) => {
      const x = p.toLowerCase()
      return x === '@playgamic+config/playgamic-config:rw'
        || x === '@playgamic+config/playgamic-config:w'
        || x === 'playgamic-config:rw'
        || x === 'playgamic-config:w'
    })
}

export function scopeEscribeConfig(scope) {
  return escribeConfig(scope)
}

export function puedeEscribirConfig() {
  return escribeConfig()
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

async function pedirConfig(metodo, ruta, cuerpo = null) {
  const a = rs.almacenes.servidor
  if (!a?.token) throw new Error(t('rsAlmacenNoConectado', { almacen: t('Almacén del servidor') }))
  const base = configHref()
  if (!base) throw new Error(t('La configuración del servidor necesita reconectar el almacén. Vuelve a conectar el almacén del servidor.'))
  const limpia = String(ruta || '').replace(/^\/+/, '')
  const cabeceras = { Authorization: `Bearer ${a.token}` }
  if (cuerpo !== null) cabeceras['Content-Type'] = 'application/json'
  const r = await fetch(`${base}/${limpia}`, {
    method: metodo,
    headers: cabeceras,
    body: cuerpo === null ? undefined : JSON.stringify(cuerpo),
    cache: 'no-store',
  })
  if (r.status === 404) return null
  if (!r.ok) throw new Error(t('rsNoSePuedeLeer', { ruta: limpia, estado: r.status }))
  return r
}

export async function leerTextoConfig(ruta) {
  const r = await pedirConfig('GET', ruta)
  return r ? r.text() : null
}

export async function escribirJsonConfig(ruta, doc) {
  const r = await pedirConfig('PUT', ruta, doc)
  if (!r) throw new Error(t('rsNoSePuedeLeer', { ruta, estado: 404 }))
  return true
}

export async function leerTextoBgg() {
  let primeroError = null
  if (configHref()) {
    try {
      const nuevo = await leerTextoConfig(RUTA_BGG_CONFIG)
      if (nuevo && String(nuevo).trim()) return nuevo
    } catch (e) { primeroError = e }
  }
  try {
    const viejo = await leerTexto('servidor', RUTA_BGG_ANTIGUA)
    if (viejo && String(viejo).trim()) return viejo
  } catch (e) { if (!primeroError) primeroError = e }
  if (primeroError) throw primeroError
  return ''
}

export async function guardarTokenBgg(token) {
  const limpio = String(token || '').trim().replace(/^Bearer\s+/i, '').trim()
  if (!limpio) throw new Error(t('El token de BGG está vacío.'))
  await escribirJsonConfig(RUTA_BGG_CONFIG, { v: 1, token: limpio })
  return limpio
}
