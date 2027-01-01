<script setup>
import { computed, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import {
  puedeEscribirConfig, leerTextoBgg, extraerTokenConfig, guardarTokenBgg,
} from '../configServidor.js'
import { recargarCredencial } from '../bgg.js'

const { t } = useI18n()
const puede = computed(() => puedeEscribirConfig())
const cargando = ref(true)
const error = ref('')
const aviso = ref('')
const tokenNuevo = ref('')
const guardandoBgg = ref(false)
const bggConfigurado = ref(false)

async function cargar() {
  if (!puede.value) { cargando.value = false; return }
  cargando.value = true
  error.value = ''
  try {
    const textoBgg = await leerTextoBgg().catch(() => '')
    bggConfigurado.value = Boolean(extraerTokenConfig(textoBgg))
  } catch (e) {
    error.value = e.message || t('No se ha podido leer la configuración del servidor.')
  } finally {
    cargando.value = false
  }
}

async function guardarToken() {
  if (guardandoBgg.value) return
  aviso.value = ''
  error.value = ''
  const token = tokenNuevo.value.trim()
  if (!token) {
    error.value = t('Escribe un token de BGG nuevo para guardarlo.')
    return
  }
  guardandoBgg.value = true
  try {
    await guardarTokenBgg(token)
    tokenNuevo.value = ''
    bggConfigurado.value = true
    await recargarCredencial().catch(() => {})
    aviso.value = t('Token de BGG guardado.')
  } catch (e) {
    error.value = e.message || t('No se ha podido guardar el token de BGG.')
  } finally {
    guardandoBgg.value = false
  }
}

onMounted(cargar)
</script>

<template>
  <div v-if="puede">
    <h2 class="text-lg font-bold">{{ $t('Configuración del servidor') }}</h2>
    <p class="ayuda mt-1">{{ $t('Visible para quienes tienen permiso de escritura en el almacén del servidor. Se guarda en public/playgamic/config/bgg.json, que cualquiera puede leer sin token.') }}</p>
    <p v-if="cargando" class="mt-2 text-sm text-tenue">{{ $t('Cargando…') }}</p>
    <template v-else>
      <form class="mt-4 border-t border-borde pt-3" @submit.prevent="guardarToken">
        <h3 class="text-sm font-semibold text-texto">{{ $t('Token de BoardGameGeek') }}</h3>
        <p class="mt-1 text-xs text-tenue">
          {{ bggConfigurado ? $t('Hay un token guardado. Escribe uno nuevo para cambiarlo.') : $t('No hay token guardado.') }}
        </p>
        <div class="mt-2 flex flex-wrap gap-2">
          <label class="sr-only" for="admin-bgg-token">{{ $t('Nuevo token de BGG') }}</label>
          <input
            id="admin-bgg-token"
            v-model="tokenNuevo"
            class="campo min-w-0 flex-1"
            type="password"
            autocomplete="new-password"
            :placeholder="$t('Nuevo token de BGG')"
          />
          <button
            type="submit"
            class="boton-principal"
            :disabled="guardandoBgg || !tokenNuevo.trim()"
          >{{ guardandoBgg ? $t('Guardando…') : $t('Guardar token') }}</button>
        </div>
      </form>

      <p v-if="error" class="mt-3 text-sm text-peligro">{{ error }}</p>
      <p v-if="aviso" class="mt-3 text-sm text-exito">{{ aviso }}</p>
    </template>
  </div>
</template>
