import { reactive } from 'vue'

// Estado de la interfaz que no vive en ningún almacén (filtros de búsqueda y
// ubicación desde la que se busca). Las partidas y los juegos están aparte.
export const estado = reactive({
  // Dónde está quien busca. Se puede cambiar desde Ajustes.
  ubicacion: { nombre: 'Valencia', lat: 39.4699, lng: -0.3763 },
  filtros: { texto: '', radio: 10, desde: '', hasta: '', minimo: 1 },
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

export function formatearFecha(iso) {
  const [a, m, d] = String(iso).split('-').map(Number)
  if (!a || !m || !d) return String(iso || '')
  const f = new Date(a, m - 1, d)
  return f.toLocaleDateString('es-ES', { weekday: 'short', day: 'numeric', month: 'short' })
}

export function plazas(p) {
  return Math.max(0, Number(p.maximo || 0) - (p.apuntados?.length || 0))
}
