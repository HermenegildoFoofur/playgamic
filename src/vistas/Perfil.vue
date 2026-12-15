<script setup>
import { computed, onMounted, reactive, ref, onBeforeUnmount } from 'vue'
import { RouterLink } from 'vue-router'
import { estado } from '../estado.js'
import { rs, leerJson, escribirJson, leerBinario, escribirBinario } from '../rs.js'

const RUTA_PERFIL = 'playgamic/perfil.json'
const RUTA_AVATAR = 'playgamic/avatar.jpg'

const conectado = computed(() => Boolean(rs.almacenes.usuario?.token))

const cargando = ref(false)
const guardando = ref(false)
const editando = ref(false)
const error = ref('')
const aviso = ref('')

const perfil = reactive({ nombre: '', ciudad: '', avatar: null })
const borrador = reactive({ nombre: '', ciudad: '' })
const avatarUrl = ref('')
const avatarNuevo = ref(null) // Blob recortado a 256×256 listo para subir
const avatarNuevoUrl = ref('')

const inicial = computed(() => (perfil.nombre || '').trim().charAt(0).toUpperCase() || '?')

// Recorta la imagen a un cuadrado de 256×256 (centrado) y la pasa a JPEG.
async function recortarAvatar(file) {
  if (!file || !file.type.startsWith('image/')) throw new Error('Elige un archivo de imagen.')
  const url = URL.createObjectURL(file)
  try {
    const img = await new Promise((ok, fallo) => {
      const i = new Image()
      i.onload = () => ok(i)
      i.onerror = () => fallo(new Error('No se ha podido leer esa imagen.'))
      i.src = url
    })
    const lado = Math.min(img.naturalWidth, img.naturalHeight)
    const lienzo = document.createElement('canvas')
    lienzo.width = 256
    lienzo.height = 256
    const ctx = lienzo.getContext('2d')
    ctx.drawImage(img, (img.naturalWidth - lado) / 2, (img.naturalHeight - lado) / 2, lado, lado, 0, 0, 256, 256)
    const blob = await new Promise((ok) => lienzo.toBlob(ok, 'image/jpeg', 0.85))
    if (!blob) throw new Error('No se ha podido preparar la imagen.')
    return blob
  } finally {
    URL.revokeObjectURL(url)
  }
}

async function elegirAvatar(ev) {
  error.value = ''
  aviso.value = ''
  const file = ev.target.files && ev.target.files[0]
  if (!file) return
  try {
    const blob = await recortarAvatar(file)
    if (avatarNuevoUrl.value) URL.revokeObjectURL(avatarNuevoUrl.value)
    avatarNuevo.value = blob
    avatarNuevoUrl.value = URL.createObjectURL(blob)
  } catch (e) {
    error.value = e.message || 'No se ha podido usar esa imagen.'
  } finally {
    ev.target.value = ''
  }
}

function quitarAvatar() {
  if (avatarNuevoUrl.value) URL.revokeObjectURL(avatarNuevoUrl.value)
  avatarNuevoUrl.value = ''
  avatarNuevo.value = null
}

async function cargarPerfil() {
  if (!conectado.value) return
  cargando.value = true
  error.value = ''
  try {
    const { documento } = await leerJson('usuario', RUTA_PERFIL)
    if (documento && typeof documento === 'object') {
      perfil.nombre = String(documento.nombre || '')
      perfil.ciudad = String(documento.ciudad || '')
      perfil.avatar = documento.avatar || null
    }
    if (perfil.avatar) {
      const blob = await leerBinario('usuario', perfil.avatar)
      if (blob) {
        if (avatarUrl.value) URL.revokeObjectURL(avatarUrl.value)
        avatarUrl.value = URL.createObjectURL(blob)
      } else {
        perfil.avatar = null
      }
    }
  } catch (e) {
    error.value = `No se ha podido leer tu perfil: ${e.message || 'error desconocido'}.`
  } finally {
    cargando.value = false
  }
}

function abrirEdicion() {
  borrador.nombre = perfil.nombre
  borrador.ciudad = perfil.ciudad
  quitarAvatar()
  error.value = ''
  aviso.value = ''
  editando.value = true
}

function cancelar() {
  quitarAvatar()
  editando.value = false
  error.value = ''
}

async function guardar() {
  error.value = ''
  aviso.value = ''
  const nombre = borrador.nombre.trim()
  const ciudad = borrador.ciudad.trim()
  if (!nombre) {
    error.value = 'Pon tu nombre.'
    return
  }
  guardando.value = true
  try {
    if (avatarNuevo.value) {
      await escribirBinario('usuario', RUTA_AVATAR, avatarNuevo.value)
      perfil.avatar = RUTA_AVATAR
      if (avatarUrl.value) URL.revokeObjectURL(avatarUrl.value)
      avatarUrl.value = URL.createObjectURL(avatarNuevo.value)
      quitarAvatar()
    }
    const documento = {
      v: 1,
      nombre,
      ciudad,
      avatar: perfil.avatar || null,
      actualizado: new Date().toISOString(),
    }
    await escribirJson('usuario', RUTA_PERFIL, documento)
    perfil.nombre = nombre
    perfil.ciudad = ciudad
    estado.usuario.nick = nombre
    editando.value = false
    aviso.value = 'Perfil guardado en tu almacén.'
  } catch (e) {
    error.value = `No se ha podido guardar: ${e.message || 'error desconocido'}.`
  } finally {
    guardando.value = false
  }
}

onMounted(cargarPerfil)
onBeforeUnmount(() => {
  if (avatarUrl.value) URL.revokeObjectURL(avatarUrl.value)
  if (avatarNuevoUrl.value) URL.revokeObjectURL(avatarNuevoUrl.value)
})
</script>

<template>
  <section class="pila-ancha">
    <div class="caja">
      <h1 class="text-xl font-bold">Tu perfil</h1>

      <div v-if="!conectado" class="mt-3">
        <p class="text-sm">Sin almacén de usuario conectado.</p>
        <RouterLink to="/conectar" class="boton-principal mt-3">Conectar almacenes</RouterLink>
      </div>

      <p v-else-if="cargando" class="mt-3 text-sm text-tenue">Leyendo tu perfil del almacén…</p>

      <template v-else>
        <!-- Vista -->
        <div v-if="!editando" class="mt-4">
          <div class="flex flex-wrap items-center gap-4">
            <img
              v-if="avatarUrl"
              :src="avatarUrl"
              alt="Tu avatar"
              class="size-20 shrink-0 rounded-full border border-borde object-cover"
            />
            <span
              v-else
              class="flex size-20 shrink-0 items-center justify-center rounded-full bg-superficie-2 text-2xl font-bold text-tenue"
              aria-hidden="true"
            >{{ inicial }}</span>
            <div class="min-w-0">
              <p class="text-lg font-bold break-words">{{ perfil.nombre || 'Sin nombre' }}</p>
              <p class="text-sm text-tenue">{{ perfil.ciudad || 'Sin ciudad' }}</p>
            </div>
          </div>

          <p class="ayuda mt-3">
            Se guarda en tu almacén, en <span class="mono">playgamic/perfil.json</span> (y el avatar en
            <span class="mono">playgamic/avatar.jpg</span>).
          </p>
          <p class="ayuda">{{ rs.almacenes.usuario.direccion }}</p>

          <button type="button" class="boton-principal mt-4 w-full sm:w-auto" @click="abrirEdicion">
            {{ perfil.nombre ? 'Editar perfil' : 'Completar perfil' }}
          </button>
          <p v-if="aviso" class="mt-3 text-sm text-exito">{{ aviso }}</p>
          <p v-if="error" class="mt-3 text-sm text-peligro">{{ error }}</p>
        </div>

        <!-- Edición -->
        <form v-else class="mt-4 pila-ancha" @submit.prevent="guardar">
          <div class="flex flex-wrap items-center gap-4">
            <img
              v-if="avatarNuevoUrl || avatarUrl"
              :src="avatarNuevoUrl || avatarUrl"
              alt="Tu avatar"
              class="size-20 shrink-0 rounded-full border border-borde object-cover"
            />
            <span
              v-else
              class="flex size-20 shrink-0 items-center justify-center rounded-full bg-superficie-2 text-2xl font-bold text-tenue"
              aria-hidden="true"
            >{{ (borrador.nombre || perfil.nombre || '?').trim().charAt(0).toUpperCase() }}</span>

            <div class="flex flex-wrap gap-3">
              <label class="boton-suave cursor-pointer">
                {{ avatarNuevoUrl || avatarUrl ? 'Cambiar foto' : 'Elegir foto' }}
                <input class="sr-only" type="file" accept="image/*" @change="elegirAvatar" />
              </label>
              <button
                v-if="avatarNuevoUrl"
                type="button"
                class="boton-suave"
                @click="quitarAvatar"
              >Descartar foto</button>
            </div>
          </div>
          <p class="ayuda">Se recorta en cuadrado y se sube con un máximo de 256×256.</p>

          <div>
            <label class="etiqueta" for="p-nombre">Nombre</label>
            <input
              id="p-nombre"
              v-model="borrador.nombre"
              class="campo"
              maxlength="60"
              autocomplete="name"
              placeholder="Cómo quieres que te llamen"
            />
          </div>

          <div>
            <label class="etiqueta" for="p-ciudad">Ciudad</label>
            <input
              id="p-ciudad"
              v-model="borrador.ciudad"
              class="campo"
              maxlength="60"
              autocomplete="address-level2"
              placeholder="Valencia"
            />
            <p class="ayuda">La ciudad es solo texto de tu perfil; para buscar se usa la de Ajustes.</p>
          </div>

          <p v-if="error" class="text-sm text-peligro">{{ error }}</p>

          <div class="flex flex-wrap gap-3">
            <button type="submit" class="boton-principal" :disabled="guardando">
              {{ guardando ? 'Guardando…' : 'Guardar perfil' }}
            </button>
            <button type="button" class="boton-suave" :disabled="guardando" @click="cancelar">Cancelar</button>
          </div>
        </form>
      </template>
    </div>

    <div class="caja">
      <h2 class="text-lg font-bold">Juegos que tengo</h2>
      <p class="ayuda">Se importarán de tu colección de BoardGameGeek en el paso 4.</p>
      <div class="mt-3 flex flex-wrap gap-2">
        <span v-for="j in estado.usuario.tengo" :key="j.id" class="pastilla">{{ j.nombre }}</span>
      </div>
    </div>

    <div class="caja">
      <h2 class="text-lg font-bold">Juegos a los que quiero jugar</h2>
      <p class="ayuda">Pueden estar en tu colección o no: se buscan en BoardGameGeek por su referencia.</p>
      <div class="mt-3 flex flex-wrap gap-2">
        <span v-for="j in estado.usuario.quieroJugar" :key="j.id" class="pastilla">{{ j.nombre }}</span>
      </div>
    </div>
  </section>
</template>
