import { reactive } from 'vue'

// Datos de ejemplo del primer paso. Todo vive en memoria: en los pasos
// siguientes las partidas saldrán del almacén público de cada persona y el
// perfil de su remoteStorage.
export const estado = reactive({
  // Dónde está quien busca. Se puede cambiar desde Ajustes.
  ubicacion: { nombre: 'Valencia', lat: 39.4699, lng: -0.3763 },
  filtros: { texto: '', radio: 10, desde: '', hasta: '', minimo: 1 },
  usuario: {
    conectado: false,
    direccion: '',
    nick: '',
    tengo: [
      { id: 230802, nombre: 'Azul' },
      { id: 178900, nombre: 'Codenames' },
      { id: 266192, nombre: 'Wingspan' },
      { id: 822, nombre: 'Carcassonne' },
    ],
    quieroJugar: [
      { id: 224517, nombre: 'Brass: Birmingham' },
      { id: 237182, nombre: 'Root' },
    ],
  },
  ajustes: {
    servidorPartidas: 'playgamic@remotestorage.eines.net',
    bgg: 'sin-conectar',
  },
})

export const partidas = reactive([
  {
    id: 'ruzafa-viernes-azul',
    titulo: 'Noche de ligeros en Ruzafa',
    fecha: '2026-12-18',
    hora: '20:30',
    lugar: 'Café La Bicicleta, Ruzafa',
    lat: 39.4632,
    lng: -0.3735,
    juegos: [{ id: 230802, nombre: 'Azul' }, { id: 178900, nombre: 'Codenames' }],
    categorias: ['Familiar', 'Fiesta'],
    minimo: 3,
    maximo: 6,
    apuntados: ['Marta', 'Lluís', 'Nerea', 'Toni'],
    anfitrion: 'Marta',
    direccionAnfitrion: 'marta@remotestorage.eines.net',
    notas: 'Traemos los dos juegos. Si alguien tiene el Dobble, que lo traiga.',
  },
  {
    id: 'carmen-sabado-brass',
    titulo: 'Brass a mesa completa',
    fecha: '2026-12-19',
    hora: '17:00',
    lugar: 'Ludoteca El Carmen',
    lat: 39.4795,
    lng: -0.3798,
    juegos: [{ id: 224517, nombre: 'Brass: Birmingham' }],
    categorias: ['Estrategia'],
    minimo: 4,
    maximo: 4,
    apuntados: ['Pau', 'Inés', 'Rocío'],
    anfitrion: 'Pau',
    direccionAnfitrion: 'pau@remotestorage.eines.net',
    notas: 'Partida larga, calculad tres horas. Nivel medio, explicamos reglas.',
  },
  {
    id: 'benimaclet-domingo-familia',
    titulo: 'Domingo familiar de mesa',
    fecha: '2026-12-20',
    hora: '11:30',
    lugar: 'Centro Cívico de Benimaclet',
    lat: 39.4865,
    lng: -0.3601,
    juegos: [{ id: 822, nombre: 'Carcassonne' }, { id: 13, nombre: 'Catan' }],
    categorias: ['Familiar'],
    minimo: 2,
    maximo: 8,
    apuntados: ['Julia', 'Marc'],
    anfitrion: 'Julia',
    direccionAnfitrion: 'julia@remotestorage.eines.net',
    notas: 'Vienen peques, hay mesa de los mayores también.',
  },
  {
    id: 'cabanyal-martes-wingspan',
    titulo: 'Wingspan y té',
    fecha: '2026-12-22',
    hora: '19:00',
    lugar: 'Casa de la Playa, Cabanyal',
    lat: 39.4672,
    lng: -0.3315,
    juegos: [{ id: 266192, nombre: 'Wingspan' }],
    categorias: ['Familiar', 'Estrategia'],
    minimo: 2,
    maximo: 5,
    apuntados: ['Álex', 'Sara'],
    anfitrion: 'Álex',
    direccionAnfitrion: 'alex@remotestorage.eines.net',
    notas: 'Con expansión de Europa. Somos gente tranquila.',
  },
  {
    id: 'mestalla-sabado-rol',
    titulo: 'One shot de rol + cena',
    fecha: '2026-12-19',
    hora: '18:00',
    lugar: 'Local vecinal, Mestalla',
    lat: 39.4728,
    lng: -0.3582,
    juegos: [],
    categorias: ['Rol', 'Cooperativo'],
    minimo: 4,
    maximo: 6,
    apuntados: ['Dani'],
    anfitrion: 'Dani',
    direccionAnfitrion: 'dani@remotestorage.eines.net',
    notas: 'Sistema sencillo, no hace falta experiencia.',
  },
])

export function distanciaKm(lat1, lng1, lat2, lng2) {
  const R = 6371
  const rad = (g) => (g * Math.PI) / 180
  const dLat = rad(lat2 - lat1)
  const dLng = rad(lng2 - lng1)
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(rad(lat1)) * Math.cos(rad(lat2)) * Math.sin(dLng / 2) ** 2
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))
}

export function formatearFecha(iso) {
  const [a, m, d] = iso.split('-').map(Number)
  const f = new Date(a, m - 1, d)
  return f.toLocaleDateString('es-ES', { weekday: 'short', day: 'numeric', month: 'short' })
}

export function plazas(p) {
  return Math.max(0, p.maximo - p.apuntados.length)
}
