// Catálogo curado de categorías y mecánicas al estilo BGG: las más usadas y
// algunas de las más ocurrentes. El "nombre" es lo que se guarda en la partida
// (los mismos textos de siempre para no romper partidas antiguas).
export const CATEGORIAS = [
  { nombre: 'Familiar', icono: '🏠', color: '#f59e0b' },
  { nombre: 'Fiesta', icono: '🎉', color: '#ec4899' },
  { nombre: 'Estrategia', icono: '♟️', color: '#6366f1' },
  { nombre: 'Cooperativo', icono: '🤝', color: '#10b981' },
  { nombre: 'Rol', icono: '🐉', color: '#8b5cf6' },
  { nombre: 'Abstracto', icono: '🔷', color: '#06b6d4' },
  { nombre: 'Cartas', icono: '🃏', color: '#ef4444' },
  { nombre: 'Dados', icono: '🎲', color: '#f97316' },
  { nombre: 'Deducción', icono: '🕵️', color: '#64748b' },
  { nombre: 'Negociación', icono: '💬', color: '#14b8a6' },
  { nombre: 'Faroleo', icono: '🎭', color: '#d946ef' },
  { nombre: 'Temático', icono: '🗺️', color: '#84cc16' },
  { nombre: 'Wargame', icono: '⚔️', color: '#b91c1c' },
  { nombre: 'Trivia', icono: '❓', color: '#0ea5e9' },
  { nombre: 'Economía', icono: '💰', color: '#eab308' },
  { nombre: 'Fantasía', icono: '🧙', color: '#a855f7' },
  { nombre: 'Ciencia ficción', icono: '🚀', color: '#3b82f6' },
]

const porNombre = new Map(CATEGORIAS.map((c) => [c.nombre, c]))

export function categoriaDe(nombre) {
  const clave = String(nombre || '')
  if (porNombre.has(clave)) return porNombre.get(clave)
  const sinAcentos = clave.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
  for (const c of CATEGORIAS) {
    const n = c.nombre.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
    if (n === sinAcentos) return c
  }
  return { nombre: clave, icono: '🎲', color: '#64748b' }
}
