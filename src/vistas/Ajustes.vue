<script setup>
import { computed, reactive, ref } from 'vue'
import { RouterLink } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { rs, NOMBRES, SERVIDOR_BASE, SERVIDOR_POR_DEFECTO, probarAlmacen, desconectar, prepararPermiso } from '../rs.js'
import { puedeEscribirConfig } from '../configServidor.js'
import { borrarCuenta } from '../cuenta.js'
import SelectorIdioma from '../componentes/SelectorIdioma.vue'
import SelectorCuenta from '../componentes/SelectorCuenta.vue'
import ConfiguracionNotificaciones from '../componentes/ConfiguracionNotificaciones.vue'

const { t } = useI18n()
const prueba = reactive({ usuario: '', servidor: '' })
const probando = reactive({ usuario: false, servidor: false })
const borrando = ref(false)
const resultadoBorrado = ref('')
const errorBorrado = ref('')
const esAdmin = computed(() => puedeEscribirConfig())
const pidiendoAdmin = ref(false)
const errorAdmin = ref('')

async function pedirAdmin() {
  if (pidiendoAdmin.value) return
  pidiendoAdmin.value = true
  errorAdmin.value = ''
  try {
    const pendiente = await prepararPermiso(SERVIDOR_BASE, 'completo', { adminConfig: true })
    if (pendiente?.authorize) window.location.assign(pendiente.authorize)
  } catch (e) {
    errorAdmin.value = e.message || t('No se ha podido pedir el permiso de administración.')
  } finally {
    pidiendoAdmin.value = false
  }
}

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
          {{ $t('quita tus referencias del índice, apuntes, notificaciones, invitaciones y seguimientos. No toca tu almacén personal ni tu parte pública.') }}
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
      <h2 class="text-lg font-bold">{{ $t('Notificaciones del sistema') }}</h2>
      <ConfiguracionNotificaciones class="mt-1" />
    </div>

    <div v-if="rs.almacenes.servidor?.token" class="caja">
      <h2 class="text-lg font-bold">{{ $t('Acceder como administrador') }}</h2>
      <template v-if="esAdmin">
        <p class="ayuda mt-1">{{ $t('Ya tienes acceso de administración en este dispositivo.') }}</p>
        <RouterLink to="/administracion" class="boton-suave mt-3">{{ $t('Ir a Administración') }}</RouterLink>
      </template>
      <template v-else>
        <p class="ayuda mt-1">{{ $t('Pide permiso de escritura para la configuración del servidor. Solo se concederá si tu cuenta está autorizada.') }}</p>
        <button
          type="button"
          class="boton-principal mt-3"
          :disabled="pidiendoAdmin"
          @click="pedirAdmin"
        >{{ pidiendoAdmin ? $t('Pidiendo permiso…') : $t('Acceder como administrador') }}</button>
        <p v-if="errorAdmin" class="mt-2 text-sm text-peligro" role="alert">{{ errorAdmin }}</p>
      </template>
    </div>
  </section>
</template>
