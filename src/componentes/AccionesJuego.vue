<script setup>
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { rs } from '../rs.js'
import { leerJuegos, guardarJuegos } from '../publico.js'

const { t } = useI18n()
const props = defineProps({
  juego: { type: Object, required: true },
  // Listas que no se quieren mostrar aquí (separadas por comas).
  ocultar: { type: String, default: '' },
})

const listas = ref({ tengo: [], quieroJugar: [], noQuieroJugar: [] })
const pendiente = ref('')

function limpiar(l) {
  if (!Array.isArray(l)) return []
  return l
    .filter((x) => x && Number.isFinite(Number(x.id)) && Number(x.id) > 0 && typeof x.nombre === 'string' && x.nombre)
    .map((x) => ({ id: Number(x.id), nombre: String(x.nombre), prioridad: Number(x.prioridad) || 0 }))
}

async function cargar() {
  if (!rs.almacenes.usuario?.token) return
  try {
    const doc = await leerJuegos()
    listas.value = {
      tengo: limpiar(doc && doc.tengo),
      quieroJugar: limpiar(doc && doc.quieroJugar),
      noQuieroJugar: limpiar(doc && doc.noQuieroJugar),
    }
  } catch (e) { /* sin lista */ }
}

function alCambiarListas(e) {
  const d = e && e.detail
  if (d && Array.isArray(d.tengo)) {
    listas.value = {
      tengo: limpiar(d.tengo),
      quieroJugar: limpiar(d.quieroJugar),
      noQuieroJugar: limpiar(d.noQuieroJugar),
    }
  } else {
    cargar()
  }
}

onMounted(() => {
  cargar()
  window.addEventListener('playgamic:misjuegos', alCambiarListas)
})
onBeforeUnmount(() => window.removeEventListener('playgamic:misjuegos', alCambiarListas))

const oculto = (lista) => String(props.ocultar || '').split(',').map((x) => x.trim()).includes(lista)
const en = (lista) => listas.value[lista].some((x) => x.id === Number(props.juego?.id))

async function alternar(lista) {
  const id = Number(props.juego?.id)
  if (!id || !props.juego?.nombre || pendiente.value) return
  pendiente.value = lista
  try {
    const doc = await leerJuegos()
    const base = {
      tengo: limpiar(doc && doc.tengo),
      quieroJugar: limpiar(doc && doc.quieroJugar),
      noQuieroJugar: limpiar(doc && doc.noQuieroJugar),
    }
    const arr = base[lista]
    const i = arr.findIndex((x) => x.id === id)
    if (i >= 0) arr.splice(i, 1)
    else arr.push({ id, nombre: String(props.juego.nombre), prioridad: 0 })
    await guardarJuegos({
      v: 1,
      tengo: base.tengo,
      quieroJugar: base.quieroJugar,
      noQuieroJugar: base.noQuieroJugar,
      actualizado: new Date().toISOString(),
    })
    listas.value = base
    window.dispatchEvent(new CustomEvent('playgamic:misjuegos', { detail: base }))
  } catch (e) { /* no se ha podido guardar */ }
  finally {
    pendiente.value = ''
  }
}
</script>

<template>
  <span v-if="rs.almacenes.usuario?.token && juego && juego.id" class="inline-flex shrink-0 items-center gap-1 align-middle" @click.stop>
    <button
      v-if="!oculto('tengo')"
      type="button"
      :disabled="!!pendiente"
      class="inline-flex size-7 shrink-0 items-center justify-center rounded-md border border-borde bg-superficie text-xs leading-none disabled:opacity-70"
      :class="en('tengo') ? 'text-peligro' : 'text-tenue'"
      :aria-label="en('tengo') ? $t('perfil.ariaQuitar', { nombre: juego.nombre }) : $t('+ Lo tengo')"
      :title="en('tengo') ? $t('perfil.ariaQuitar', { nombre: juego.nombre }) : $t('+ Lo tengo')"
      @click.stop="alternar('tengo')"
    >
      <span v-if="pendiente === 'tengo'" class="puntos-pensando" aria-hidden="true"><span></span><span></span><span></span></span>
      <i v-else :class="en('tengo') ? 'fa-solid fa-minus' : 'fa-solid fa-plus'" aria-hidden="true"></i>
    </button>
    <button
      v-if="!oculto('quieroJugar')"
      type="button"
      :disabled="!!pendiente"
      class="inline-flex size-7 shrink-0 items-center justify-center rounded-md border border-borde bg-superficie text-xs leading-none disabled:opacity-70"
      :class="en('quieroJugar') ? 'text-acento' : 'text-tenue'"
      :aria-label="en('quieroJugar') ? $t('Está en quiero jugar (pulsa para quitarlo)') : $t('Poner también en quiero jugar')"
      :title="en('quieroJugar') ? $t('Está en quiero jugar (pulsa para quitarlo)') : $t('Poner también en quiero jugar')"
      @click.stop="alternar('quieroJugar')"
    >
      <span v-if="pendiente === 'quieroJugar'" class="puntos-pensando" aria-hidden="true"><span></span><span></span><span></span></span>
      <template v-else>
        <i v-if="en('quieroJugar')" class="fa-solid fa-star" aria-hidden="true"></i>
        <i v-else class="fa-regular fa-star" aria-hidden="true"></i>
      </template>
    </button>
    <button
      v-if="!oculto('noQuieroJugar')"
      type="button"
      :disabled="!!pendiente"
      class="inline-flex size-7 shrink-0 items-center justify-center rounded-md border border-borde bg-superficie text-xs leading-none disabled:opacity-70"
      :class="en('noQuieroJugar') ? 'text-peligro' : 'text-tenue'"
      :aria-label="en('noQuieroJugar') ? $t('perfil.ariaQuitar', { nombre: juego.nombre }) : $t('+ No quiero')"
      :title="en('noQuieroJugar') ? $t('perfil.ariaQuitar', { nombre: juego.nombre }) : $t('+ No quiero')"
      @click.stop="alternar('noQuieroJugar')"
    >
      <span v-if="pendiente === 'noQuieroJugar'" class="puntos-pensando" aria-hidden="true"><span></span><span></span><span></span></span>
      <i v-else class="fa-solid fa-thumbs-down" aria-hidden="true"></i>
    </button>
  </span>
</template>
