<script setup>
import { computed, reactive, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import SelectorCuenta from '../componentes/SelectorCuenta.vue'
import {
  rs, NOMBRES, SERVIDOR_BASE, SERVIDOR_POR_DEFECTO, prepararPermiso, configurado, desconectar,
} from '../rs.js'

const { t } = useI18n()
const router = useRouter()
const route = useRoute()

function usuarioPropuesto() {
  if (rs.almacenes.usuario?.direccion) return rs.almacenes.usuario.direccion
  const sugerido = rs.usuarioSugerido || ''
  if (!sugerido || sugerido.includes('@')) return sugerido
  const servidor = String(rs.almacenes.servidor?.direccion || '').trim().toLowerCase()
  const host = servidor.includes('@') ? servidor.slice(servidor.indexOf('@') + 1) : ''
  return host ? `${sugerido}@${host}` : sugerido
}

const direccion = reactive({
  usuario: usuarioPropuesto(),
  servidor: rs.almacenes.servidor?.direccion || '',
})
const errores = reactive({ usuario: '', servidor: '' })
const generando = reactive({ usuario: false, servidor: false })
const modo = ref(route.name === 'conectar-otro' ? 'avanzado' : 'facil')
const errorFacil = ref('')
const generandoFacil = ref(false)


const conectadoUsuario = computed(() => Boolean(rs.almacenes.usuario?.token))
const conectadoServidor = computed(() => Boolean(rs.almacenes.servidor?.token))
const todoListo = computed(() => configurado())
const mostrarAvanzado = computed(() => modo.value === 'avanzado' || conectadoServidor.value || conectadoUsuario.value)

// El host del almacén del servidor completa tu dirección si escribes solo tu usuario.
const hostServidor = computed(() => {
  const s = (rs.almacenes.servidor?.direccion || direccion.servidor || '').trim().toLowerCase()
  const i = s.indexOf('@')
  return i >= 0 ? s.slice(i + 1) : ''
})

const direccionUsuarioFinal = computed(() => {
  const u = direccion.usuario.trim().toLowerCase()
  if (!u) return ''
  if (u.includes('@')) return u
  return hostServidor.value ? `${u}@${hostServidor.value}` : ''
})

const esServidorPorDefecto = computed(
  () => direccion.servidor.trim().toLowerCase() === SERVIDOR_POR_DEFECTO.toLowerCase()
)

watch(() => route.name, (nombre) => {
  if (nombre === 'conectar-otro') modo.value = 'avanzado'
  else if (nombre === 'conectar') modo.value = 'facil'
})

function cambiarModo() {
  if (modo.value === 'facil') {
    modo.value = 'avanzado'
    if (route.name !== 'conectar-otro') router.push('/conectar/otro-servidor')
  } else {
    modo.value = 'facil'
    if (route.name !== 'conectar') router.replace('/conectar')
  }
}

async function conectarFacil() {
  errorFacil.value = ''
  generandoFacil.value = true
  try {
    const pendiente = await prepararPermiso(SERVIDOR_BASE, 'completo')
    if (pendiente?.authorize) window.location.assign(pendiente.authorize)
  } catch (e) {
    errorFacil.value = e.message || t('No se ha podido preparar el permiso.')
  } finally {
    generandoFacil.value = false
  }
}

// Para añadir OTRA cuenta hay que cerrar antes la sesión del servidor, porque
// su página de autorización usa la cuenta que ya está abierta. Al cerrarla,
// vuelve a aparecer el formulario de entrar donde se escribe la nueva cuenta.
function cerrarSesionServidor() {
  return new Promise((res) => {
    const f = document.createElement('iframe')
    f.setAttribute('aria-hidden', 'true')
    f.style.display = 'none'
    f.src = `https://${SERVIDOR_BASE}/salir`
    f.onload = () => setTimeout(res, 400)
    f.onerror = () => res()
    document.body.appendChild(f)
    setTimeout(() => { f.remove(); res() }, 3000)
  })
}

async function anadirCuenta() {
  errorFacil.value = ''
  generandoFacil.value = true
  try {
    const pendiente = await prepararPermiso(SERVIDOR_BASE, 'completo')
    await cerrarSesionServidor()
    if (pendiente?.authorize) window.location.assign(pendiente.authorize)
  } catch (e) {
    errorFacil.value = e.message || t('No se ha podido preparar el permiso.')
  } finally {
    generandoFacil.value = false
  }
}

async function generar(ambito) {
  errores[ambito] = ''
  const dir = ambito === 'usuario' ? direccionUsuarioFinal.value : direccion[ambito].trim()
  if (!dir) {
    errores[ambito] = ambito === 'usuario'
      ? 'acceso.escribeUsuario'
      : 'Escribe la dirección del almacén del servidor.'
    return
  }
  if (ambito === 'usuario' && dir === SERVIDOR_POR_DEFECTO.toLowerCase()) {
    errores.usuario = 'Esa es la cuenta del almacén del servidor por defecto y no se puede usar como almacén personal. Usa tu propia cuenta.'
    return
  }
  generando[ambito] = true
  try {
    const pendiente = await prepararPermiso(dir, ambito)
    if (ambito === 'servidor') direccion.servidor = pendiente.direccion
    if (pendiente?.authorize) {
      window.location.assign(pendiente.authorize)
      return
    }
  } catch (e) {
    errores[ambito] = e.message || 'No se ha podido preparar el permiso.'
  } finally {
    generando[ambito] = false
  }
}

async function usarServidorPorDefecto() {
  direccion.servidor = SERVIDOR_POR_DEFECTO
  await generar('servidor')
}

function olvidar(ambito) {
  errores[ambito] = ''
  desconectar(ambito)
}

function entrar() {
  router.push('/')
}
</script>

<template>
  <section class="pila-ancha">

    <div
      v-if="rs.retorno"
      class="caja"
      :class="rs.retorno.ok ? 'border-exito/50' : 'border-peligro/50'"
    >
      <p v-if="rs.canjeando" class="text-sm text-tenue" role="status">{{ $t('Conectando con tu almacén… un momento.') }}</p>
      <p class="text-sm" :class="rs.retorno.ok ? 'text-exito' : 'text-peligro'" role="status">
        <strong>{{ rs.retorno.ok ? $t('Hecho:') : $t('Atención:') }}</strong> {{ rs.retorno.mensaje }}
      </p>
    </div>

    <div v-if="rs.cuentas.length" class="caja">
      <h2 class="text-lg font-bold">{{ $t('Cuentas conectadas') }}</h2>
      <p class="ayuda mt-1">{{ $t('Elige cuál quieres usar o añade otra.') }}</p>
      <p class="ayuda mt-1">{{ $t('Para añadir otra cuenta se abrirá la página del servidor; se cierra la sesión actual y ahí escribes la nueva cuenta.') }}</p>
      <div class="mt-3 flex flex-wrap items-center gap-3">
        <SelectorCuenta />
        <button
          type="button"
          class="boton-suave px-3 py-1.5 text-xs"
          :disabled="generandoFacil"
          @click="anadirCuenta"
        >{{ generandoFacil ? $t('Conectando…') : $t('Añadir otra cuenta') }}</button>
      </div>
    </div>

    <div v-if="!conectadoServidor && !conectadoUsuario && modo === 'facil'" class="caja">
      <h2 class="text-lg font-bold">{{ $t('Entra con tu cuenta en el servidor de Playgamic') }}</h2>
      <button
        type="button"
        class="boton-principal mt-3 w-full sm:w-auto"
        :disabled="generandoFacil"
        @click="conectarFacil"
      >{{ generandoFacil ? $t('Conectando…') : $t('Entrar al servidor de Playgamic') }}</button>
      <p v-if="errorFacil" class="mt-2 text-sm text-peligro">{{ errorFacil }}</p>
      <p class="ayuda mt-2">
        {{ $t('Te llevaremos a la página del servidor para entrar o crear tu cuenta y autorizar a Playgamic una sola vez.') }}
      </p>
    </div>

    <div v-if="!conectadoServidor && !conectadoUsuario" class="caja">
      <button
        type="button"
        class="boton-suave w-full sm:w-auto"
        @click="cambiarModo"
      >{{ modo === 'facil' ? $t('Usar otro servidor diferente') : $t('Volver al servidor de Playgamic') }}</button>
    </div>

    <template v-if="mostrarAvanzado">
    <div class="caja">
      <h1 class="text-xl font-bold">{{ $t('Playgamic no guarda tus datos') }}</h1>
      <p class="mt-1 text-sm">
        <i18n-t keypath="acceso.filosofia">
          <template #rs><a href="https://remotestorage.io/" target="_blank" rel="noopener noreferrer" class="underline underline-offset-2 hover:text-acento">remoteStorage</a></template>
          <template #acerca><RouterLink to="/acerca" class="underline underline-offset-2 hover:text-acento">{{ $t('Acerca de') }}</RouterLink></template>
        </i18n-t>
      </p>
    </div>
    <!-- 1. Almacén del servidor -->
    <section class="caja">
      <div class="flex items-start gap-3">
        <span class="paso">1</span>
        <div class="min-w-0 flex-1">
          <h2 class="text-lg font-bold">{{ $t('Almacén del servidor') }}</h2>
          <p class="mt-1 text-sm">
            <i18n-t keypath="acceso.servidorExplica">
              <template #fuerte><strong>{{ $t('Es el más importante:') }}</strong></template>
              <template #servidor><span class="mono">{{ SERVIDOR_POR_DEFECTO }}</span></template>
            </i18n-t>
          </p>

          <div v-if="conectadoServidor" class="mt-3 pila">
            <p class="text-sm">
              <span class="pastilla pastilla-bien">{{ $t('conectado') }}</span>
              <span class="mono ml-2">{{ rs.almacenes.servidor.direccion }}</span>
            </p>
            <button type="button" class="boton-suave w-full sm:w-auto" @click="olvidar('servidor')">{{ $t('Desconectar') }}</button>
          </div>

          <template v-else>
            <label class="etiqueta mt-3" for="dir-servidor">{{ $t('Dirección del almacén del servidor') }}</label>
            <input
              id="dir-servidor"
              v-model="direccion.servidor"
              class="campo mono"
              :placeholder="$t('acceso.placeholderServidor')"
              autocomplete="off"
              autocapitalize="off"
              spellcheck="false"
              @keyup.enter="generar('servidor')"
            />
            <p v-if="errores.servidor" class="mt-2 text-sm text-peligro">{{ $t(errores.servidor) }}</p>

            <div class="mt-3 flex flex-wrap gap-3">
              <button
                type="button"
                class="boton-principal w-full sm:w-auto"
                :disabled="generando.servidor"
                @click="generar('servidor')"
              >
                {{ generando.servidor ? $t('Conectando…') : $t('Conectar') }}
              </button>
              <button
                v-if="!esServidorPorDefecto"
                type="button"
                class="boton-suave w-full sm:w-auto"
                :disabled="generando.servidor"
                @click="usarServidorPorDefecto"
              >{{ $t('Usar {servidor}', { servidor: SERVIDOR_POR_DEFECTO }) }}</button>
            </div>
            <p v-if="generando.servidor" class="ayuda mt-2" role="status" aria-live="polite">
              {{ $t('Buscando el servidor de tu almacén… puede tardar unos segundos.') }}
            </p>

          </template>
        </div>
      </div>
    </section>

    <!-- 2. Tu almacén (usuario) -->
    <section class="caja" :class="{ 'opacity-70': !conectadoServidor }">
      <div class="flex items-start gap-3">
        <span class="paso">2</span>
        <div class="min-w-0 flex-1">
          <h2 class="text-lg font-bold">{{ $t('Tu almacén') }}</h2>
          <p class="ayuda">
            {{ $t('Tu remoteStorage personal: ahí vivirán tu perfil, tus juegos, tus sitios y tus partidas.') }}
          </p>

          <div v-if="conectadoUsuario" class="mt-3 pila">
            <p class="text-sm">
              <span class="pastilla pastilla-bien">{{ $t('conectado') }}</span>
              <span class="mono ml-2">{{ rs.almacenes.usuario.direccion }}</span>
            </p>
            <button type="button" class="boton-suave w-full sm:w-auto" @click="olvidar('usuario')">{{ $t('Desconectar') }}</button>
          </div>

          <template v-else>
            <p v-if="!conectadoServidor" class="mt-3 text-sm text-tenue">
              {{ $t('Primero conecta el almacén del servidor: este paso se abre después.') }}
            </p>
            <template v-else>
              <label class="etiqueta mt-3" for="dir-usuario">{{ hostServidor ? $t('Tu usuario') : $t('Dirección de tu almacén') }}</label>
              <div class="flex w-full overflow-hidden rounded-lg border border-borde bg-fondo text-sm transition focus-within:border-acento focus-within:ring-2 focus-within:ring-acento/30">
                <input
                  id="dir-usuario"
                  v-model="direccion.usuario"
                  class="min-w-0 flex-1 bg-transparent px-3 py-2 font-mono text-sm text-texto outline-none placeholder:text-tenue"
                  :placeholder="hostServidor ? $t('tu-usuario') : $t('acceso.placeholderDireccion')"
                  autocomplete="off"
                  autocapitalize="off"
                  spellcheck="false"
                  @keyup.enter="generar('usuario')"
                />
                <span
                  v-if="hostServidor && !direccion.usuario.includes('@')"
                  class="flex shrink-0 items-center border-l border-borde bg-superficie-2 px-2.5 font-mono text-sm text-tenue"
                >@{{ hostServidor }}</span>
              </div>
              <p v-if="rs.usuarioSugerido" class="ayuda mt-1">
                <i18n-t keypath="acceso.usuarioSegunPermiso">
                  <template #usuario><span class="mono">{{ rs.usuarioSugerido }}</span></template>
                </i18n-t>
              </p>
              <p v-if="hostServidor" class="ayuda mt-1">
                <i18n-t v-if="direccionUsuarioFinal" keypath="acceso.seConectara">
                  <template #direccion><span class="mono">{{ direccionUsuarioFinal }}</span></template>
                </i18n-t>
                <i18n-t v-else keypath="acceso.escribeUsuarioCompleta">
                  <template #servidor><span class="mono">{{ hostServidor }}</span></template>
                </i18n-t>
                {{ ' ' }}{{ $t('acceso.otroServidor') }}
              </p>
              <p v-if="errores.usuario" class="mt-2 text-sm text-peligro">{{ $t(errores.usuario) }}</p>

              <button
                type="button"
                class="boton-principal mt-3 w-full sm:w-auto"
                :disabled="generando.usuario"
                @click="generar('usuario')"
              >
                {{ generando.usuario ? $t('Conectando…') : $t('Conectar') }}
              </button>
              <p v-if="generando.usuario" class="ayuda mt-2" role="status" aria-live="polite">
                {{ $t('Buscando el servidor de tu almacén… puede tardar unos segundos.') }}
              </p>
            </template>
          </template>
        </div>
      </div>
    </section>

    </template>

    <div v-if="todoListo" class="caja border-exito/50">
      <p class="text-sm text-exito"><strong>{{ $t('Los dos almacenes están conectados.') }}</strong></p>
      <button type="button" class="boton-principal mt-3 w-full sm:w-auto" @click="entrar">{{ $t('Entrar en Playgamic') }}</button>
    </div>
  </section>
</template>
