<script setup>
import { computed } from 'vue'
import { RouterLink } from 'vue-router'
import { estado, partidas, distanciaKm, formatearFecha, plazas } from '../estado.js'

const resultados = computed(() => {
  const { texto, radio, desde, hasta, minimo } = estado.filtros
  const t = texto.trim().toLowerCase()
  return partidas
    .map((p) => ({ ...p, distancia: distanciaKm(estado.ubicacion.lat, estado.ubicacion.lng, p.lat, p.lng) }))
    .filter((p) => p.distancia <= radio)
    .filter((p) => !t || `${p.titulo} ${p.lugar} ${p.juegos.map((j) => j.nombre).join(' ')} ${p.categorias.join(' ')}`.toLowerCase().includes(t))
    .filter((p) => !desde || p.fecha >= desde)
    .filter((p) => !hasta || p.fecha <= hasta)
    .filter((p) => p.maximo >= minimo)
    .sort((a, b) => a.fecha.localeCompare(b.fecha) || a.distancia - b.distancia)
})

function km(n) {
  return n < 1 ? `${Math.round(n * 1000)} m` : `${n.toFixed(1).replace('.', ',')} km`
}
</script>

<template>
  <section class="pila-ancha">
    <div class="caja">
      <h1 class="text-xl font-bold">Partidas cerca de ti</h1>
      <p class="ayuda mt-1">
        Buscando desde <strong class="text-texto">{{ estado.ubicacion.nombre }}</strong>. El radio se mide en línea recta
        desde ahí; el lugar se cambia en Ajustes.
      </p>

      <div class="mt-4 grid gap-3 sm:grid-cols-2">
        <div class="sm:col-span-2">
          <label class="etiqueta" for="f-texto">Juego, categoría o sitio</label>
          <input id="f-texto" v-model="estado.filtros.texto" class="campo" type="search" placeholder="wingspan, familiar, Ruzafa…" />
        </div>
        <div>
          <label class="etiqueta" for="f-radio">Distancia máxima ({{ estado.filtros.radio }} km)</label>
          <input id="f-radio" v-model.number="estado.filtros.radio" class="w-full accent-[var(--tono-acento)]" type="range" min="1" max="30" step="1" />
        </div>
        <div>
          <label class="etiqueta" for="f-min">A partir de cuántos jugadores</label>
          <input id="f-min" v-model.number="estado.filtros.minimo" class="campo" type="number" min="1" max="12" />
        </div>
        <div>
          <label class="etiqueta" for="f-desde">Desde</label>
          <input id="f-desde" v-model="estado.filtros.desde" class="campo" type="date" />
        </div>
        <div>
          <label class="etiqueta" for="f-hasta">Hasta</label>
          <input id="f-hasta" v-model="estado.filtros.hasta" class="campo" type="date" />
        </div>
      </div>
    </div>

    <p class="text-sm text-tenue">
      {{ resultados.length }} {{ resultados.length === 1 ? 'partida' : 'partidas' }}
    </p>

    <div class="rejilla grid items-stretch gap-4 sm:grid-cols-2">
      <article v-for="p in resultados" :key="p.id" class="caja flex flex-col">
        <RouterLink :to="`/partida/${p.id}`" class="font-titulo text-lg font-bold text-texto hover:text-acento">
          {{ p.titulo }}
        </RouterLink>
        <p class="mt-1 text-sm text-texto">
          <strong>{{ formatearFecha(p.fecha) }}</strong> · {{ p.hora }} · <span class="font-mono">{{ km(p.distancia) }}</span>
        </p>
        <p class="text-sm text-tenue">{{ p.lugar }}</p>

        <div class="mt-2 flex flex-wrap gap-1.5">
          <span v-for="j in p.juegos" :key="j.id" class="pastilla">{{ j.nombre }}</span>
          <span v-for="c in p.categorias" :key="c" class="pastilla">{{ c }}</span>
        </div>

        <p class="mt-3 text-xs text-tenue">
          De {{ p.minimo }} a {{ p.maximo }} jugadores ·
          <span :class="plazas(p) > 0 ? 'text-exito' : 'text-peligro'">{{ plazas(p) > 0 ? `quedan ${plazas(p)} plazas` : 'completa' }}</span>
        </p>

        <RouterLink :to="`/partida/${p.id}`" class="boton-suave mt-3 w-full">Ver partida</RouterLink>
      </article>
    </div>

    <p v-if="!resultados.length" class="caja text-center text-sm text-tenue">
      No hay partidas con esos filtros. Prueba a subir la distancia o quitar fechas.
    </p>
  </section>
</template>
