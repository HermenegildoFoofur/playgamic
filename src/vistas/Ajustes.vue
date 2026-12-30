<script setup>
import { computed, onMounted, reactive, ref } from 'vue'
import { RouterLink } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { rs, NOMBRES, SERVIDOR_POR_DEFECTO, probarAlmacen, desconectar } from '../rs.js'
import { avisos, pedirPermisoNotificaciones, refrescarPermisoNotificaciones, preferenciasSistema, guardarPreferenciasSistema } from '../avisos.js'
import { borrarCuenta } from '../cuenta.js'
import SelectorIdioma from '../componentes/SelectorIdioma.vue'
import SelectorCuenta from '../componentes/SelectorCuenta.vue'

const { t } = useI18n()
const prueba = reactive({ usuario: '', servidor: '' })
const probando = reactive({ usuario: false, servidor: false })
const soportaNotificaciones = computed(() => typeof Notification !== 'undefined')
const etiquetasTipos = computed(() => ({
  dm: t('Mensajes directos'),
  chat: t('Chats de partidas'),
  grupo: t('Grupos (mensajes e invitaciones)'),
  invitacion: t('Invitaciones a partidas'),
  evento: t('Avisos de partidas'),
}))
const borrando = ref(false)
const resultadoBorrado = ref('')
const errorBorrado = ref('')
onMounted(() => refrescarPermisoNotificaciones())

async function probar(ambito) {
  probando[ambito] = true
  prueba[ambito] = ''
  const r = await probarAlmacen(ambito)
  probando[ambito] = false
  if (r.ok) prueba[ambito] = r.vacio ? t('Responde bien (almacén vacío todavía).') : t('Responde bien.')
  else prueba[ambito] = t('acceso.noResponde', { motivo: r.motivo })
}

function raizServidor(ambito) {
  const href = String(rs.almacenes[ambito]?.href || '')
  if (!href) return ''
  try {
    const u = new URL(href)
    return `${u.origin}/`
  } catch (e) {
    return ''
  }
}

function quitar(ambito) {
  prueba[ambito] = ''
  desconectar(ambito)
}

function limpiarDatosLocales() {
  try {
    for (let i = localStorage.length - 1; i >= 0; i -= 1) {
      const k = localStorage.key(i)
      if (k && k.startsWith('playgamic:') && k !== 'playgamic:tema') localStorage.removeItem(k)
    }
  } catch (e) { /* sin almacenamiento */ }
}

async function borrar(tambienAlmacen) {
  resultadoBorrado.value = ''
  errorBorrado.value = ''
  const aviso = tambienAlmacen
    ? t('acceso.confirmarBorradoTodo')
    : t('acceso.confirmarBorradoServidor')
  if (!window.confirm(aviso)) return
  borrando.value = true
  try {
    const r = await borrarCuenta({ tambienAlmacen })
    if (tambienAlmacen) {
      desconectar('usuario')
      desconectar('servidor')
      limpiarDatosLocales()
      window.location.href = `${location.origin}${import.meta.env.BASE_URL}conectar`
      return
    }
    resultadoBorrado.value = r.errores.length
      ? t('acceso.borradoHechoParcial', { n: r.borrados, errores: r.errores.length }, r.borrados)
      : t('acceso.borradoHecho', { n: r.borrados }, r.borrados)
  } catch (e) {
    errorBorrado.value = e.message || t('No se ha podido borrar la cuenta.')
  } finally {
    borrando.value = false
  }
}
</script>

<template>
  <section class="pila-ancha">
    <div class="caja tarjeta-perfil fondo-perfil-lavanda tarjeta-ajustes">
      <h1 class="text-xl font-bold">{{ $t('Ajustes') }}</h1>
    </div>

    <div class="caja">
      <SelectorIdioma />
    </div>

    <div class="caja">
      <h2 class="text-lg font-bold">{{ $t('Almacenes') }}</h2>
      <p class="ayuda">
        {{ $t('Tus datos (perfil, juegos, partidas y tus sitios) están en tu almacén de usuario; el índice de partidas y apuntes, en el del servidor. Los permisos se dan en la página de cada servidor y puedes retirarlos cuando quieras. El sitio desde el que buscas partidas y su historial se guardan en tu perfil privado y se cambian al buscar partidas.') }}
      </p>

      <div v-if="rs.cuentas.length" class="mt-3 flex flex-wrap items-center gap-3">
        <span class="text-sm font-semibold text-texto">{{ $t('Cuenta activa') }}:</span>
        <SelectorCuenta />
        <RouterLink to="/conectar" class="boton-suave px-3 py-1.5 text-xs">{{ $t('Añadir otra cuenta') }}</RouterLink>
      </div>

      <div class="mt-4 pila">
        <div v-for="ambito in ['usuario', 'servidor']" :key="ambito" class="border-t border-borde pt-3">
          <div class="flex flex-wrap items-center gap-2">
            <strong class="text-sm">{{ $t(NOMBRES[ambito]) }}</strong>
            <span class="pastilla" :class="rs.almacenes[ambito]?.token ? 'pastilla-bien' : 'pastilla-mal'">
              {{ rs.almacenes[ambito]?.token ? $t('conectado') : $t('sin conectar') }}
            </span>
          </div>
          <p class="mono mt-1 text-sm break-all">
            {{ rs.almacenes[ambito]?.direccion || (ambito === 'servidor' ? SERVIDOR_POR_DEFECTO : $t('Sin dirección')) }}
          </p>

          <template v-if="rs.almacenes[ambito]?.token">
            <div class="mt-2 flex flex-wrap items-center gap-3">
              <button type="button" class="boton-suave px-3 py-1.5 text-xs" :disabled="probando[ambito]" @click="probar(ambito)">
                {{ probando[ambito] ? $t('Probando…') : $t('Probar') }}
              </button>
              <button type="button" class="boton-peligro px-3 py-1.5 text-xs" @click="quitar(ambito)">{{ $t('Desconectar') }}</button>
              <a
                v-if="raizServidor(ambito)"
                :href="raizServidor(ambito)"
                target="_blank"
                rel="noopener noreferrer"
                class="boton-suave px-3 py-1.5 text-xs"
              >{{ $t('Ve tus datos en tu servidor') }}</a>
            </div>
            <p v-if="prueba[ambito]" class="ayuda mt-1">{{ prueba[ambito] }}</p>
          </template>
        </div>
      </div>

      <RouterLink to="/conectar" class="boton-suave mt-4 w-full sm:w-auto">{{ $t('Conectar o cambiar almacenes') }}</RouterLink>
    </div>


    <div class="caja">
      <h2 class="text-lg font-bold">{{ $t('Borrar mi cuenta') }}</h2>
      <p class="ayuda mt-1">
        {{ $t('Puedes borrar tu cuenta y toda la información relativa a ti. Tu almacén personal está bajo tu control: si lo mantienes, puedes seguir usándolo y su parte pública continúa accesible.') }}
      </p>
      <ul class="ayuda mt-2 list-disc space-y-1 pl-5">
        <li>
          <strong>{{ $t('Borrar solo lo del almacén del servidor:') }}</strong>
          {{ $t('quita tus referencias del índice, apuntes, avisos, invitaciones y seguimientos. No toca tu almacén personal ni tu parte pública.') }}
        </li>
        <li>
          <strong>{{ $t('Borrar también los datos de mi almacén:') }}</strong>
          {{ $t('además borra tu perfil público, avatar, juegos, partidas, claves, mensajes, chats y seguimiento de tu almacén. Tu parte pública deja de estar accesible.') }}
        </li>
      </ul>
      <div class="mt-3 flex flex-wrap gap-2">
        <button type="button" class="boton-peligro px-3 py-1.5 text-xs" :disabled="borrando" @click="borrar(false)">
          {{ $t('Borrar solo lo del servidor') }}
        </button>
        <button type="button" class="boton-peligro px-3 py-1.5 text-xs" :disabled="borrando" @click="borrar(true)">
          {{ $t('Borrar también mi almacén') }}
        </button>
      </div>
      <p v-if="borrando" class="ayuda mt-2">{{ $t('Borrando…') }}</p>
      <p v-if="resultadoBorrado" class="mt-2 text-sm text-exito" role="status">{{ resultadoBorrado }}</p>
      <p v-if="errorBorrado" class="mt-2 text-sm text-peligro" role="alert">{{ errorBorrado }}</p>
    </div>

    <div class="caja">
      <h2 class="text-lg font-bold">{{ $t('Avisos de mensajes') }}</h2>
      <p v-if="!soportaNotificaciones" class="ayuda mt-1">
        {{ $t('Este navegador no permite avisos del navegador. En iPhone, añade Playgamic a la pantalla de inicio para poder activarlos.') }}
      </p>
      <template v-else>
        <p v-if="avisos.permiso === 'granted'" class="mt-1 text-sm text-exito"><i class="fa-solid fa-circle-check" aria-hidden="true"></i> {{ $t('Avisos del navegador activados.') }}</p>
        <p v-else-if="avisos.permiso === 'denied'" class="mt-1 text-sm text-peligro">
          <i class="fa-solid fa-ban" aria-hidden="true"></i> {{ $t('Notificaciones bloqueadas por el navegador. Pulsa el icono del candado o de ajustes junto a la dirección → Permisos → Notificaciones → Permitir.') }}
        </p>
        <p v-else class="ayuda mt-1">{{ $t('Avisos del navegador desactivados. Actívalos para recibir notificaciones cuando llegue un mensaje.') }}</p>
        <button
          v-if="avisos.permiso === 'default'"
          type="button"
          class="boton-principal mt-3"
          @click="pedirPermisoNotificaciones"
        ><i class="fa-solid fa-bell" aria-hidden="true"></i> {{ $t('Activar avisos del navegador') }}</button>
        <div class="mt-4 border-t border-borde pt-3">
          <p class="text-sm font-semibold">{{ $t('Qué avisos del sistema quieres recibir:') }}</p>
          <ul class="mt-2 pila">
            <li
              v-for="(etiqueta, clave) in etiquetasTipos"
              :key="clave"
              class="flex items-center justify-between gap-3 border-t border-borde pt-2"
            >
              <label :for="'sis-' + clave" class="text-sm text-texto">{{ etiqueta }}</label>
              <input
                :id="'sis-' + clave"
                v-model="preferenciasSistema[clave]"
                type="checkbox"
                class="size-4 shrink-0 accent-[var(--tono-acento)]"
                @change="guardarPreferenciasSistema"
              />
            </li>
          </ul>
          <p class="ayuda mt-2">{{ $t('Se guardan en este dispositivo. En Android las notificaciones de la app aparecen en un único canal General; aquí decides cuáles se muestran.') }}</p>
        </div>
      </template>
    </div>
  </section>
</template>
