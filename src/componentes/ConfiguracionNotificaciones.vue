<script setup>
import { computed, onMounted } from 'vue'
import { useI18n } from 'vue-i18n'
import {
  avisos, pedirPermisoNotificaciones, refrescarPermisoNotificaciones,
  preferenciasSistema, guardarPreferenciasSistema,
} from '../avisos.js'

const { t } = useI18n()

const props = defineProps({
  // Muestra el estado del permiso del navegador y el botón para activarlo.
  permiso: { type: Boolean, default: true },
  // Muestra los badges por tipo de notificación.
  tipos: { type: Boolean, default: true },
})

const soportaNotificaciones = computed(() => typeof Notification !== 'undefined')
const etiquetasTipos = computed(() => ({
  dm: t('Mensajes directos'),
  chat: t('Chats de partidas'),
  grupo: t('Grupos (mensajes e invitaciones)'),
  invitacion: t('Invitaciones a partidas'),
  evento: t('Notificaciones de partidas'),
}))

onMounted(() => refrescarPermisoNotificaciones())

function alternarTipo(clave) {
  preferenciasSistema[clave] = preferenciasSistema[clave] === false
  guardarPreferenciasSistema()
}
</script>

<template>
  <div>
    <template v-if="props.permiso">
      <p v-if="!soportaNotificaciones" class="ayuda mt-1">
        {{ $t('Este navegador no permite notificaciones del navegador. En iPhone, añade Playgamic a la pantalla de inicio para poder activarlas.') }}
      </p>
      <template v-else>
        <p v-if="avisos.permiso === 'granted'" class="mt-1 text-sm text-exito"><i class="fa-solid fa-circle-check" aria-hidden="true"></i> {{ $t('Notificaciones activadas.') }}</p>
        <p v-else-if="avisos.permiso === 'denied'" class="mt-1 text-sm text-peligro">
          <i class="fa-solid fa-ban" aria-hidden="true"></i> {{ $t('Notificaciones bloqueadas por el navegador. Pulsa el icono del candado o de ajustes junto a la dirección → Permisos → Notificaciones → Permitir.') }}
        </p>
        <p v-else class="ayuda mt-1">{{ $t('Notificaciones desactivadas. Actívalas para recibir notificaciones cuando llegue un mensaje.') }}</p>
        <button
          v-if="avisos.permiso === 'default'"
          type="button"
          class="boton-principal mt-3"
          @click="pedirPermisoNotificaciones"
        ><i class="fa-solid fa-bell" aria-hidden="true"></i> {{ $t('Activar notificaciones') }}</button>
      </template>
    </template>

    <div v-if="props.tipos" :class="props.permiso ? 'mt-4 border-t border-borde pt-3' : ''">
      <p class="text-sm font-semibold">{{ $t('Qué notificaciones del sistema quieres recibir:') }}</p>
      <div class="mt-2 flex flex-wrap gap-2">
        <span
          v-for="(etiqueta, clave) in etiquetasTipos"
          :key="clave"
          class="pastilla flex max-w-full flex-wrap items-center gap-1 !rounded-xl py-1"
        >
          <span class="min-w-0 break-words text-xs">{{ etiqueta }}</span>
          <button
            type="button"
            class="boton-pastilla shrink-0"
            :class="preferenciasSistema[clave] !== false ? 'text-acento' : 'text-tenue'"
            :aria-pressed="preferenciasSistema[clave] !== false"
            :aria-label="etiqueta"
            :title="etiqueta"
            @click="alternarTipo(clave)"
          >
            <i v-if="preferenciasSistema[clave] !== false" class="fa-solid fa-bell" aria-hidden="true"></i>
            <i v-else class="fa-solid fa-bell-slash" aria-hidden="true"></i>
          </button>
        </span>
      </div>
      <p class="ayuda mt-2">{{ $t('Se guardan en este dispositivo. En Android las notificaciones de la app aparecen en un único canal General; aquí decides cuáles se muestran.') }}</p>
    </div>
  </div>
</template>
