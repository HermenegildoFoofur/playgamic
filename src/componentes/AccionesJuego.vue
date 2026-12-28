<script setup>
import { onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { rs } from '../rs.js'
import { misJuegosEstado, cargarMisJuegos, alternarMiLista, estaEnMiLista } from '../misJuegos.js'

const { t } = useI18n()
const props = defineProps({
  juego: { type: Object, required: true },
  // Listas que no se quieren mostrar aquí (separadas por comas).
  ocultar: { type: String, default: '' },
})

const pendiente = ref('')

onMounted(() => {
  if (rs.almacenes.usuario?.token) cargarMisJuegos()
})

const oculto = (lista) => String(props.ocultar || '').split(',').map((x) => x.trim()).includes(lista)
const en = (lista) => estaEnMiLista(lista, props.juego?.id)

async function alternar(lista) {
  if (!props.juego?.id || !props.juego?.nombre || pendiente.value) return
  pendiente.value = lista
  try {
    await alternarMiLista(lista, props.juego)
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
