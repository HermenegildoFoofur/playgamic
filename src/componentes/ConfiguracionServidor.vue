<script setup>
import { computed, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { rs } from '../rs.js'
import {
  puedeEscribirConfig, leerTextoBgg, extraerTokenConfig,
  leerAdmins, guardarAdmins, guardarTokenBgg,
} from '../configServidor.js'
import { recargarCredencial } from '../bgg.js'

const { t } = useI18n()
const puede = computed(() => puedeEscribirConfig())
const cargando = ref(true)
const error = ref('')
const aviso = ref('')
const adminsTexto = ref('')
const guardandoAdmins = ref(false)
const tokenNuevo = ref('')
const guardandoBgg = ref(false)
const bggConfigurado = ref(false)
const miDireccion = computed(() => String(rs.almacenes.usuario?.direccion || '').toLowerCase())

async function cargar() {
  if (!puede.value) { cargando.value = false; return }
  cargando.value = true
  error.value = ''
  try {
    const [admins, textoBgg] = await Promise.all([leerAdmins(), leerTextoBgg().catch(() => '')])
    adminsTexto.value = admins.join('\n')
    bggConfigurado.value = Boolean(extraerTokenConfig(textoBgg))
  } catch (e) {
    error.value = e.message || t('No se ha podido leer la configuración del servidor.')
  } finally {
    cargando.value = false
  }
}

async function guardarListaAdmins() {
  if (guardandoAdmins.value) return
  aviso.value = ''
  error.value = ''
  const lineas = adminsTexto.value.split(/[\n,]+/).map((x) => x.trim().toLowerCase()).filter(Boolean)
  const malas = lineas.filter((d) => !/^[a-z0-9._+-]+@[a-z0-9.-]+$/.test(d))
  if (malas.length) {
    error.value = t('Revisa estas direcciones: {lista}', { lista: malas.join(', ') })
    return
  }
  const unicas = [...new Set(lineas)]
  if (miDireccion.value && !unicas.includes(miDireccion.value)) {
    if (!window.confirm(t('Te has quitado de la lista de administradores. ¿Continuar?'))) return
  }
  guardandoAdmins.value = true
  try {
    const guardadas = await guardarAdmins(unicas)
    adminsTexto.value = guardadas.join('\n')
    aviso.value = t('Administradores guardados.')
  } catch (e) {
    error.value = e.message || t('No se han podido guardar los administradores.')
  } finally {
    guardandoAdmins.value = false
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
    <p class="ayuda mt-1">{{ $t('Solo visible para administradores con permiso de escritura en la configuración del servidor.') }}</p>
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

      <form class="mt-4 border-t border-borde pt-3" @submit.prevent="guardarListaAdmins">
        <label class="text-sm font-semibold text-texto" for="admin-lista">{{ $t('Usuarios administradores') }}</label>
        <p class="mt-1 text-xs text-tenue">{{ $t('Una dirección por línea (usuario@servidor).') }}</p>
        <textarea
          id="admin-lista"
          v-model="adminsTexto"
          class="campo mt-2 font-mono text-xs"
          rows="4"
          spellcheck="false"
          placeholder="usuario@servidor"
        ></textarea>
        <button
          type="submit"
          class="boton-principal mt-2"
          :disabled="guardandoAdmins"
        >{{ guardandoAdmins ? $t('Guardando…') : $t('Guardar administradores') }}</button>
      </form>

      <p v-if="error" class="mt-3 text-sm text-peligro">{{ error }}</p>
      <p v-if="aviso" class="mt-3 text-sm text-exito">{{ aviso }}</p>
    </template>
  </div>
</template>
