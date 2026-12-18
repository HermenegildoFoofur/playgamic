import { reactive } from 'vue'
import { idioma, t } from './i18n.js'

// Estado de la interfaz que no vive en ningún almacén (filtros de búsqueda y
// ubicación desde la que se busca). Las partidas y los juegos están aparte.
export const estado = reactive({
  // Dónde está quien busca. Se puede cambiar desde Ajustes.
  ubicacion: { nombre: 'Valencia', lat: 39.4699, lng: -0.3763 },
  filtros: { texto: '', radio: 10, desde: claveFechaLocal(new Date()), hasta: claveFechaLocal(new Date()), minimo: 1 },
  usuario: { nick: '' },
})

export function distanciaKm(lat1, lng1, lat2, lng2) {
  const R = 6371
  const rad = (g) => (g * Math.PI) / 180
  const dLat = rad(lat2 - lat1)
  const dLng = rad(lng2 - lng1)
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(rad(lat1)) * Math.cos(rad(lat2)) * Math.sin(dLng / 2) ** 2
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))
}

function claveFechaLocal(d) {
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const dia = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${dia}`
}

export function relacionFecha(iso) {
  const f = String(iso || '')
  if (!f) return ''
  const hoy = new Date()
  hoy.setHours(12, 0, 0, 0)
  if (f === claveFechaLocal(hoy)) return 'hoy'
  const manana = new Date(hoy)
  manana.setDate(manana.getDate() + 1)
  if (f === claveFechaLocal(manana)) return 'manana'
  return ''
}

export function formatearFecha(iso) {
  const [a, m, d] = String(iso).split('-').map(Number)
  if (!a || !m || !d) return String(iso || '')
  const f = new Date(a, m - 1, d)
  const local = idioma.value || 'es'
  return f.toLocaleDateString(local === 'es' ? 'es-ES' : local, { weekday: 'short', day: 'numeric', month: 'short' })
}

export function fechaConEtiqueta(iso) {
  const rel = relacionFecha(iso)
  const fecha = formatearFecha(iso)
  if (rel === 'hoy') return `${t('Hoy')}, ${fecha}`
  if (rel === 'manana') return `${t('Mañana')}, ${fecha}`
  return fecha
}

export function plazas(p) {
  return Math.max(0, Number(p.maximo || 0) - (p.apuntados?.length || 0))
}
