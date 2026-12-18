import { reactive } from 'vue'

// Contador global de peticiones de red visibles para la persona usuaria.
// Solo se muestra si la petición tarda un poco, para no parpadear en cargas rápidas.
export const red = reactive({
  activas: 0,
  visible: false,
})

let alarma = null
const RETARDO_MS = 350

export function empezarPeticion() {
  red.activas += 1
  if (red.activas === 1 && !alarma) {
    alarma = setTimeout(() => {
      alarma = null
      if (red.activas > 0) red.visible = true
    }, RETARDO_MS)
  }
}

export function terminarPeticion() {
  red.activas = Math.max(0, red.activas - 1)
  if (red.activas === 0) {
    if (alarma) { clearTimeout(alarma); alarma = null }
    red.visible = false
  }
}

export async function fetchConEstado(url, opciones = {}) {
  empezarPeticion()
  try {
    return await fetch(url, opciones)
  } finally {
    terminarPeticion()
  }
}
