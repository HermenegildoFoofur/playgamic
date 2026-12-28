import { reactive } from 'vue'
import { rs } from './rs.js'
import { leerJuegos, guardarJuegos } from './publico.js'

// Estado compartido de las listas de juegos de la cuenta activa. Así los
// botones de juego de toda la página leen y escriben la misma información y
// no se hace una lectura del almacén por cada botón.
export const misJuegosEstado = reactive({
  tengo: [],
  quieroJugar: [],
  noQuieroJugar: [],
  de: '',
  cargado: false,
  cargando: null,
})

export function limpiarListaJuegos(l) {
  if (!Array.isArray(l)) return []
  return l
    .filter((x) => x && Number.isFinite(Number(x.id)) && Number(x.id) > 0 && typeof x.nombre === 'string' && x.nombre)
    .map((x) => ({ id: Number(x.id), nombre: String(x.nombre), prioridad: Number(x.prioridad) || 0 }))
}

export function aplicarMisJuegos(d) {
  if (!d) return
  if (Array.isArray(d.tengo)) misJuegosEstado.tengo = limpiarListaJuegos(d.tengo)
  if (Array.isArray(d.quieroJugar)) misJuegosEstado.quieroJugar = limpiarListaJuegos(d.quieroJugar)
  if (Array.isArray(d.noQuieroJugar)) misJuegosEstado.noQuieroJugar = limpiarListaJuegos(d.noQuieroJugar)
}

export async function cargarMisJuegos(forzar = false) {
  const mi = String(rs.almacenes?.usuario?.direccion || '').toLowerCase()
  if (!mi) return misJuegosEstado
  if (!forzar && misJuegosEstado.de === mi) {
    if (misJuegosEstado.cargando) await misJuegosEstado.cargando
    if (misJuegosEstado.cargado) return misJuegosEstado
  }
  if (misJuegosEstado.cargando) {
    await misJuegosEstado.cargando
    if (!forzar && misJuegosEstado.de === mi && misJuegosEstado.cargado) return misJuegosEstado
  }
  misJuegosEstado.cargando = (async () => {
    try {
      const doc = await leerJuegos()
      if (doc && typeof doc === 'object') {
        aplicarMisJuegos(doc)
        misJuegosEstado.de = mi
        misJuegosEstado.cargado = true
      }
    } catch (e) { /* se mantiene lo último cargado */ }
    finally {
      misJuegosEstado.cargando = null
    }
  })()
  await misJuegosEstado.cargando
  return misJuegosEstado
}

export function estaEnMiLista(lista, juegoId) {
  const id = Number(juegoId)
  return (misJuegosEstado[lista] || []).some((x) => x.id === id)
}

export async function alternarMiLista(lista, juego) {
  const id = Number(juego?.id)
  if (!id || !juego?.nombre) return false
  if (!misJuegosEstado.cargado) await cargarMisJuegos()
  const base = {
    tengo: misJuegosEstado.tengo.map((x) => ({ ...x })),
    quieroJugar: misJuegosEstado.quieroJugar.map((x) => ({ ...x })),
    noQuieroJugar: misJuegosEstado.noQuieroJugar.map((x) => ({ ...x })),
  }
  const arr = base[lista]
  const i = arr.findIndex((x) => x.id === id)
  if (i >= 0) arr.splice(i, 1)
  else arr.push({ id, nombre: String(juego.nombre), prioridad: 0 })
  await guardarJuegos({
    v: 1,
    tengo: base.tengo,
    quieroJugar: base.quieroJugar,
    noQuieroJugar: base.noQuieroJugar,
    actualizado: new Date().toISOString(),
  })
  aplicarMisJuegos(base)
  try { window.dispatchEvent(new CustomEvent('playgamic:misjuegos', { detail: base })) } catch (e) { /* nada */ }
  return true
}

if (typeof window !== 'undefined') {
  window.addEventListener('playgamic:misjuegos', (e) => {
    const d = e && e.detail
    if (d && Array.isArray(d.tengo)) aplicarMisJuegos(d)
  })
}
