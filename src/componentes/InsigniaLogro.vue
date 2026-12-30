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
import primer_amigo from '../assets/logros/primer-amigo.svg'
import buena_compania from '../assets/logros/buena-compania.svg'
import circulo_de_amigos from '../assets/logros/circulo-de-amigos.svg'
import primer_grupo from '../assets/logros/primer-grupo.svg'
import compa_grupo from '../assets/logros/compa-grupo.svg'
import alma_de_grupo from '../assets/logros/alma-de-grupo.svg'
import primeras_palabras from '../assets/logros/primeras-palabras.svg'
import conversador from '../assets/logros/conversador.svg'
import gran_comunicador from '../assets/logros/gran-comunicador.svg'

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
  'primer-amigo': primer_amigo,
  'buena-compania': buena_compania,
  'circulo-de-amigos': circulo_de_amigos,
  'primer-grupo': primer_grupo,
  'compa-grupo': compa_grupo,
  'alma-de-grupo': alma_de_grupo,
  'primeras-palabras': primeras_palabras,
  'conversador': conversador,
  'gran-comunicador': gran_comunicador,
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
