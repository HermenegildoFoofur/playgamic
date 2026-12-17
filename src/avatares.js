import avDado from './assets/avatar-dado.svg'
import avMeeple from './assets/avatar-meeple.svg'
import avGato from './assets/avatar-gato.svg'
import avBuho from './assets/avatar-buho.svg'
import avFantasma from './assets/avatar-fantasma.svg'
import avRobot from './assets/avatar-robot.svg'

// Avatares graciosos listos para elegir (SVG propios, sin fondo para que se vea el color).
export const AVATARES = [
  { id: 'dado', nombre: 'Dado risueño', src: avDado, color: '#fde68a' },
  { id: 'meeple', nombre: 'Meeple feliz', src: avMeeple, color: '#ddd6fe' },
  { id: 'gato', nombre: 'Gato jugón', src: avGato, color: '#fed7aa' },
  { id: 'buho', nombre: 'Búho sabio', src: avBuho, color: '#c7d2fe' },
  { id: 'fantasma', nombre: 'Fantasma tramposo', src: avFantasma, color: '#bae6fd' },
  { id: 'robot', nombre: 'Robot con dados', src: avRobot, color: '#bbf7d0' },
]

export const FONDOS_AVATAR = [
  { id: 'amarillo', color: '#fde68a', nombre: 'Amarillo' },
  { id: 'melocoton', color: '#fed7aa', nombre: 'Melocotón' },
  { id: 'rosa', color: '#fbcfe8', nombre: 'Rosa' },
  { id: 'rojo', color: '#fecaca', nombre: 'Coral' },
  { id: 'lila', color: '#ddd6fe', nombre: 'Lila' },
  { id: 'azul', color: '#bae6fd', nombre: 'Azul cielo' },
  { id: 'turquesa', color: '#99f6e4', nombre: 'Turquesa' },
  { id: 'verde', color: '#bbf7d0', nombre: 'Verde menta' },
  { id: 'arena', color: '#e7d3b3', nombre: 'Arena' },
  { id: 'gris', color: '#cbd5e1', nombre: 'Gris' },
]

export const FONDOS_PERFIL = [
  { id: 'suave', nombre: 'Suave' },
  { id: 'oceano', nombre: 'Océano' },
  { id: 'atardecer', nombre: 'Atardecer' },
  { id: 'bosque', nombre: 'Bosque' },
  { id: 'lavanda', nombre: 'Lavanda' },
  { id: 'fiesta', nombre: 'Fiesta' },
  { id: 'noche', nombre: 'Noche' },
  { id: 'arena', nombre: 'Arena' },
]

export const FONDO_PERFIL_DEFECTO = 'suave'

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
