<script setup>
import { computed } from 'vue'
import primera_sesion from '../assets/logros/primera-sesion.svg'
import cronista from '../assets/logros/cronista.svg'
import archivero from '../assets/logros/archivero.svg'
import primera_partida from '../assets/logros/primera-partida.svg'
import veterano from '../assets/logros/veterano.svg'
import leyenda from '../assets/logros/leyenda.svg'
import primera_victoria from '../assets/logros/primera-victoria.svg'
import ganador from '../assets/logros/ganador.svg'
import campeon from '../assets/logros/campeon.svg'
import buen_perdedor from '../assets/logros/buen-perdedor.svg'
import creador from '../assets/logros/creador.svg'
import organizador from '../assets/logros/organizador.svg'
import fiel from '../assets/logros/fiel.svg'
import especialista from '../assets/logros/especialista.svg'
import en_equipo from '../assets/logros/en-equipo.svg'

const props = defineProps({
  id: { type: String, default: '' },
  nombre: { type: String, default: '' },
  conseguido: { type: Boolean, default: true },
  tamano: { type: String, default: 'size-14' },
})

const iconos = {
  'primera-sesion': primera_sesion,
  'cronista': cronista,
  'archivero': archivero,
  'primera-partida': primera_partida,
  'veterano': veterano,
  'leyenda': leyenda,
  'primera-victoria': primera_victoria,
  'ganador': ganador,
  'campeon': campeon,
  'buen-perdedor': buen_perdedor,
  'creador': creador,
  'organizador': organizador,
  'fiel': fiel,
  'especialista': especialista,
  'en-equipo': en_equipo,
}
const src = computed(() => iconos[props.id] || '')
</script>

<template>
  <img
    v-if="src"
    :src="src"
    :alt="nombre || id"
    :title="nombre || id"
    class="insignia-logro shrink-0 object-contain transition"
    :class="[tamano, { 'opacity-45 grayscale': !conseguido }]"
  />
</template>
