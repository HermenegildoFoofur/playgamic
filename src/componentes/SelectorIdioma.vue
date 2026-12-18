<script setup>
import { IDIOMAS, idioma, cambiarIdioma } from '../i18n.js'

function elegir(evento) {
  cambiarIdioma(evento.target.value)
}
</script>

<template>
  <div>
    <label class="etiqueta" for="selector-idioma">{{ $t('Idioma') }}</label>
    <select id="selector-idioma" class="campo" :value="idioma" @change="elegir">
      <option v-for="i in IDIOMAS" :key="i.codigo" :value="i.codigo">{{ i.nombre }}</option>
    </select>
    <p class="ayuda mt-1">{{ $t('Elige el idioma de la interfaz.') }}</p>
  </div>
</template>
