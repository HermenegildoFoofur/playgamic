import avDado from './assets/avatar-dado.svg'
import avMeeple from './assets/avatar-meeple.svg'
import avGato from './assets/avatar-gato.svg'
import avBuho from './assets/avatar-buho.svg'
import avFantasma from './assets/avatar-fantasma.svg'
import avRobot from './assets/avatar-robot.svg'
import dibJuego from './assets/detalle-tarjeta.svg'
import dibFichas from './assets/detalle-perfil-fichas.svg'
import dibCartas from './assets/detalle-perfil-cartas.svg'
import dibMeeples from './assets/detalle-perfil-meeples.svg'
import dibPartidaDados from './assets/detalle-partida-dados.svg'
import dibPartidaHex from './assets/detalle-partida-hex.svg'

// Avatares graciosos listos para elegir (SVG propios, sin fondo para que se vea el color).
export const AVATARES = [
  { id: 'dado', nombre: 'Dado risueño', src: avDado, color: '#facc15' },
  { id: 'meeple', nombre: 'Meeple feliz', src: avMeeple, color: '#c084fc' },
  { id: 'gato', nombre: 'Gato jugón', src: avGato, color: '#fb923c' },
  { id: 'buho', nombre: 'Búho sabio', src: avBuho, color: '#818cf8' },
  { id: 'fantasma', nombre: 'Fantasma tramposo', src: avFantasma, color: '#38bdf8' },
  { id: 'robot', nombre: 'Robot con dados', src: avRobot, color: '#4ade80' },
]

export const FONDOS_AVATAR = [
  { id: 'amarillo', color: '#facc15', nombre: 'Amarillo' },
  { id: 'naranja', color: '#fb923c', nombre: 'Naranja' },
  { id: 'coral', color: '#fb7185', nombre: 'Coral' },
  { id: 'rosa', color: '#f472b6', nombre: 'Rosa' },
  { id: 'violeta', color: '#c084fc', nombre: 'Violeta' },
  { id: 'indigo', color: '#818cf8', nombre: 'Índigo' },
  { id: 'azul', color: '#38bdf8', nombre: 'Azul' },
  { id: 'turquesa', color: '#2dd4bf', nombre: 'Turquesa' },
  { id: 'verde', color: '#4ade80', nombre: 'Verde' },
  { id: 'rojo', color: '#f87171', nombre: 'Rojo' },
]

export const FONDOS_PERFIL = [
  { id: 'neutro', nombre: 'Sin fondo' },
  { id: 'oceano', nombre: 'Océano' },
  { id: 'atardecer', nombre: 'Atardecer' },
  { id: 'bosque', nombre: 'Bosque' },
  { id: 'lavanda', nombre: 'Lavanda' },
  { id: 'fiesta', nombre: 'Fiesta' },
  { id: 'noche', nombre: 'Noche' },
  { id: 'arena', nombre: 'Arena' },
]

// Dibujos para el fondo del perfil (los mismos id que en el selector son solo para usuario).
export const FONDOS_IMAGEN_PERFIL = [
  { id: 'ninguno', nombre: 'Sin fondo', src: '' },
  { id: 'fichas', nombre: 'Fichas', src: dibFichas },
  { id: 'cartas', nombre: 'Cartas', src: dibCartas },
  { id: 'meeples', nombre: 'Meeples', src: dibMeeples },
]

// Dibujos para el fondo de las partidas: 3 distintos a los del perfil + sin fondo.
export const DIBUJOS_PARTIDA = [
  { id: 'ninguno', nombre: 'Sin fondo', src: '' },
  { id: 'juego', nombre: 'Juegos', src: dibJuego },
  { id: 'dados', nombre: 'Dados', src: dibPartidaDados },
  { id: 'hex', nombre: 'Hexágonos', src: dibPartidaHex },
]

export const FONDO_PERFIL_DEFECTO = 'neutro'
export const FONDO_IMAGEN_DEFECTO = 'fichas'
export const DIBUJO_PARTIDA_DEFECTO = 'juego'

export function presetPorId(id) {
  return AVATARES.find((a) => a.id === id) || null
}

export function esPresetValido(id) {
  return AVATARES.some((a) => a.id === id)
}

export function esFondoAvatarValido(color) {
  return /^#[0-9a-fA-F]{6}$/.test(String(color || ''))
}

export function esFondoPerfilValido(id) {
  return FONDOS_PERFIL.some((f) => f.id === id)
}

export function claseFondoPerfil(id) {
  return `fondo-perfil-${esFondoPerfilValido(id) ? id : FONDO_PERFIL_DEFECTO}`
}

export function esFondoImagenValido(id) {
  return FONDOS_IMAGEN_PERFIL.some((d) => d.id === id)
}

export function claseDibujoPerfil(id) {
  return `dibujo-perfil-${esFondoImagenValido(id) ? id : FONDO_IMAGEN_DEFECTO}`
}

export function esDibujoPartidaValido(id) {
  return DIBUJOS_PARTIDA.some((d) => d.id === id)
}

export function claseDibujoPartida(id) {
  return `dibujo-partida-${esDibujoPartidaValido(id) ? id : DIBUJO_PARTIDA_DEFECTO}`
}
