// Búsqueda de lugares y direcciones con OpenStreetMap (Nominatim).
// Su política pide una petición por segundo como máximo y nada de autocompletar
// mientras se escribe: por eso se busca solo cuando la persona pulsa o envía.

import { t } from './i18n.js'
import { fetchConEstado } from './red.js'

const URL_NOMINATIM = 'https://nominatim.openstreetmap.org/search'

let ultimaLlamada = 0

function nombreCorto(display) {
  const partes = String(display || '').split(',').map((s) => s.trim()).filter(Boolean)
  return partes.length <= 3 ? partes.join(', ') : partes.slice(0, 3).join(', ')
}

export async function buscarLugares(texto) {
  const q = String(texto || '').trim()
  if (q.length < 3) throw new Error(t('Escribe al menos tres letras del lugar o la dirección.'))
  const espera = Math.max(0, ultimaLlamada + 1100 - Date.now())
  if (espera) await new Promise((ok) => setTimeout(ok, espera))
  ultimaLlamada = Date.now()

  const url = new URL(URL_NOMINATIM)
  url.searchParams.set('format', 'jsonv2')
  url.searchParams.set('q', q)
  url.searchParams.set('limit', '6')
  url.searchParams.set('accept-language', 'es')
  url.searchParams.set('addressdetails', '0')

  let res
  try {
    res = await fetchConEstado(url, { headers: { Accept: 'application/json' } })
  } catch (e) {
    throw new Error(t('No se ha podido contactar con OpenStreetMap.'))
  }
  if (!res.ok) throw new Error(t('lugaresErrorRespuesta', { codigo: res.status }))
  const datos = await res.json()
  return (Array.isArray(datos) ? datos : [])
    .map((d) => ({
      nombre: String(d.display_name || ''),
      corto: nombreCorto(d.display_name),
      lat: Number(d.lat),
      lng: Number(d.lon),
      tipo: String(d.type || d.category || ''),
    }))
    .filter((d) => Number.isFinite(d.lat) && Number.isFinite(d.lng) && d.corto)
}
