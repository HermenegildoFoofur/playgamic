<script setup>
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { RouterLink, useRouter } from 'vue-router'
import {
  avisos, cargarHistorialAvisos, marcarAvisoVisto, borrarNotificacion, borrarNotificaciones,
  refrescarAvisosCuenta, borrarNotificacionDeCuenta, borrarNotificacionesDeCuenta,
} from '../avisos.js'
import ConfiguracionNotificaciones from '../componentes/ConfiguracionNotificaciones.vue'
import { rs, activarCuenta } from '../rs.js'

const { t, locale } = useI18n()
const router = useRouter()
cargarHistorialAvisos()

const seleccionadas = ref([])
const lista = computed(() => [...avisos.todos])
const todas = computed(() => lista.value.length > 0 && seleccionadas.value.length === lista.value.length)

function alternarTodas() {
  seleccionadas.value = todas.value ? [] : lista.value.map((n) => n.idGlobal || n.id)
}

async function abrir(n) {
  if (n.cuenta && n.cuenta !== String(rs.cuentaActiva || '').toLowerCase()) {
    activarCuenta(n.cuenta)
    await refrescarAvisosCuenta()
  }
  marcarAvisoVisto(n)
  if (n.ruta) router.push(n.ruta)
}

function borrarUna(n) {
  borrarNotificacionDeCuenta(n.id, n.cuenta)
  const clave = n.idGlobal || n.id
  seleccionadas.value = seleccionadas.value.filter((id) => id !== clave && id !== n.id)
}

function borrarSeleccionadas() {
  if (!seleccionadas.value.length) return
  if (!window.confirm(t('¿Borrar las notificaciones seleccionadas?'))) return
  const elegidas = new Set(seleccionadas.value)
  const porCuenta = new Map()
  for (const n of lista.value) {
    if (!elegidas.has(n.idGlobal || n.id)) continue
    const c = n.cuenta || String(rs.cuentaActiva || '').toLowerCase()
    if (!porCuenta.has(c)) porCuenta.set(c, [])
    porCuenta.get(c).push(n.id)
  }
  for (const [cuenta, ids] of porCuenta.entries()) borrarNotificacionesDeCuenta(ids, cuenta)
  seleccionadas.value = []
}

function borrarTodas() {
  if (!lista.value.length) return
  if (!window.confirm(t('¿Borrar todas las notificaciones?'))) return
  const porCuenta = new Map()
  for (const n of lista.value) {
    const c = n.cuenta || String(rs.cuentaActiva || '').toLowerCase()
    if (!porCuenta.has(c)) porCuenta.set(c, [])
    porCuenta.get(c).push(n.id)
  }
  for (const [cuenta, ids] of porCuenta.entries()) borrarNotificacionesDeCuenta(ids, cuenta)
  seleccionadas.value = []
}

function fechaHora(iso) {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  try {
    return d.toLocaleString(locale.value, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
  } catch (e) { return d.toLocaleString() }
}
</script>

<template>
  <section class="pila-ancha">
    <div class="caja tarjeta-perfil fondo-avisos tarjeta-avisos">
      <div class="flex flex-wrap items-start justify-between gap-3">
        <div class="min-w-0">
          <h1 class="text-xl font-bold">{{ $t('Notificaciones') }}</h1>
          <p class="ayuda mt-1">{{ $t('Historial de tus notificaciones.') }}</p>
        </div>
        <RouterLink to="/" class="boton-suave">{{ $t('Volver') }}</RouterLink>
      </div>
      <div v-if="lista.length" class="mt-3 flex flex-wrap items-center gap-2 border-t border-borde pt-3">
        <label class="flex items-center gap-2 text-sm text-texto">
          <input
            type="checkbox"
            class="accent-[var(--tono-acento)]"
            :checked="todas"
            @change="alternarTodas"
          />
          {{ $t('Seleccionar todas') }}
        </label>
        <button
          type="button"
          class="boton-suave px-3 py-1.5 text-xs"
          :disabled="!seleccionadas.length"
          @click="borrarSeleccionadas"
        ><i class="fa-solid fa-trash-can" aria-hidden="true"></i> {{ $t('Borrar seleccionadas') }}<span v-if="seleccionadas.length"> ({{ seleccionadas.length }})</span></button>
        <button
          type="button"
          class="boton-peligro px-3 py-1.5 text-xs"
          @click="borrarTodas"
        ><i class="fa-solid fa-trash" aria-hidden="true"></i> {{ $t('Borrar todas') }}</button>
      </div>
    </div>

    <div class="caja">
      <h2 class="text-lg font-bold">{{ $t('Notificaciones del sistema') }}</h2>
      <ConfiguracionNotificaciones class="mt-1" />
    </div>

    <p v-if="!lista.length" class="caja text-center text-sm text-tenue">{{ $t('No tienes notificaciones.') }}</p>

    <ul v-else class="grid gap-2">
      <li
        v-for="n in lista"
        :key="n.idGlobal || n.id"
        class="caja flex items-start gap-3"
        :class="{ 'opacity-70': n.leido }"
      >
        <input
          v-model="seleccionadas"
          type="checkbox"
          :value="n.idGlobal || n.id"
          class="mt-1 accent-[var(--tono-acento)]"
          :aria-label="$t('Seleccionar notificación')"
        />
        <button type="button" class="min-w-0 flex-1 text-left" @click="abrir(n)">
          <span class="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span class="text-sm font-semibold text-texto break-words">
              {{ n.tipo === 'evento' ? n.texto : (n.tipo === 'dm' ? $t('Mensaje de {nombre}', { nombre: n.nombre }) : (n.tipo === 'invitacion' ? $t('avisos.invitacionDe', { nombre: n.nombre }) : (n.tipo === 'grupo-alta' ? $t('avisosTeHaAnadidoAlGrupo', { titulo: n.titulo }) : (n.tipo === 'grupo-invitacion' ? $t('avisosTeHaInvitadoAlGrupo', { nombre: n.nombre, titulo: n.titulo }) : $t('{nombre} en {titulo}', { nombre: n.nombre, titulo: n.titulo }))))) }}
            </span>
            <span v-if="!n.leido" class="pastilla-mal px-2 py-0.5 text-[0.65rem]">{{ $t('Nueva') }}</span>
          </span>
          <span v-if="n.tipo === 'evento' ? n.titulo : (n.tipo === 'grupo-alta' ? n.nombre : n.texto)" class="mt-0.5 block whitespace-pre-wrap text-xs text-tenue break-words">{{ n.tipo === 'evento' ? n.titulo : (n.tipo === 'grupo-alta' ? n.nombre : n.texto) }}</span>
          <span v-if="n.enviado" class="mt-1 block text-[0.7rem] text-tenue">{{ fechaHora(n.enviado) }}</span>
        </button>
        <button
          type="button"
          class="boton-emoji shrink-0"
          :aria-label="$t('Borrar notificación')"
          :title="$t('Borrar notificación')"
          @click="borrarUna(n)"
        ><i class="fa-solid fa-trash-can" aria-hidden="true"></i></button>
      </li>
    </ul>
  </section>
</template>
