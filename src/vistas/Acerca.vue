<script setup>
const urlCarga = `${import.meta.env.BASE_URL}?cargando=true`
</script>

<template>
  <section class="pila-ancha">
    <div class="caja tarjeta-perfil fondo-perfil-bosque dibujo-perfil-meeples tarjeta-comunidad">
      <h1 class="text-xl font-bold">{{ $t('Acerca de Playgamic') }}</h1>
      <p class="ayuda mt-1">
        {{ $t('Playgamic es una aplicación para buscar y organizar partidas de juegos de mesa con gente cercana. No hay una base de datos central: cada persona guarda lo suyo en su propio almacén de remoteStorage y decide qué comparte.') }}
      </p>
    </div>

    <div class="caja">
      <h2 class="text-lg font-bold">{{ $t('Nuestra filosofía') }}</h2>
      <div class="mt-3 space-y-3 text-sm text-texto">
        <p>
          <strong>{{ $t('Cada persona es dueña de sus datos.') }}</strong>
          {{ $t('Tu perfil, tus juegos, tus partidas y tus mensajes viven en tu almacén, bajo tu control. No te pedimos una cuenta en un servidor nuestro ni vendemos ni rastreamos tu información; tú concedes los permisos y puedes retirarlos cuando quieras.') }}
        </p>
        <p>
          <strong>{{ $t('Creemos en el software libre.') }}</strong>
          {{ $t('Playgamic se publica bajo licencia AGPL-3.0: su código es abierto, se puede auditar, mejorar y compartir. Queremos que la herramienta esté al servicio de quien la usa, no al revés.') }}
        </p>
        <p>
          {{ $t('Si tienes una idea, una sugerencia o un fallo que contar, escríbelo en GitHub. Las mejoras de la comunidad ayudan a que Playgamic siga creciendo.') }}
        </p>
      </div>
      <div class="mt-4 flex flex-wrap gap-2">
        <a
          href="https://github.com/HermenegildoFoofur/playgamic/issues"
          target="_blank"
          rel="noopener noreferrer"
          class="boton-principal"
        ><i class="fa-brands fa-github" aria-hidden="true"></i> {{ $t('Sugerencias y mejoras en GitHub') }}</a>
        <a
          href="https://github.com/HermenegildoFoofur/playgamic"
          target="_blank"
          rel="noopener noreferrer"
          class="boton-suave"
        ><i class="fa-solid fa-code" aria-hidden="true"></i> {{ $t('Código fuente') }}</a>
      </div>
    </div>

    <div class="caja">
      <h2 class="text-lg font-bold">{{ $t('Privacidad y criptografía') }}</h2>
      <div class="mt-3 space-y-3 text-sm text-texto">
        <p>
          {{ $t('La conexión con tu almacén usa autorización OAuth con PKCE (S256). La contraseña de tu cuenta nunca pasa por Playgamic: solo se guarda en tu navegador el permiso que concedes al almacén.') }}
        </p>
        <ul class="list-disc space-y-2 pl-5">
          <li>
            <strong>{{ $t('Identidad:') }}</strong>
            <i18n-t keypath="acerca.identidad">
              <template #ecdh><strong>ECDH P-256</strong></template>
              <template #ecdsa><strong>ECDSA P-256</strong></template>
            </i18n-t>
          </li>
          <li>
            <strong>{{ $t('Partidas privadas:') }}</strong>
            <i18n-t keypath="acerca.partidasPrivadas">
              <template #aes><strong>AES-256-GCM</strong></template>
            </i18n-t>
          </li>
          <li>
            <strong>{{ $t('Chats de partida:') }}</strong>
            {{ $t('los mensajes se cifran con AES-256-GCM por época y van firmados con ECDSA; las claves de cada época también se reparten con sobres ECDH firmados.') }}
          </li>
          <li>
            <strong>{{ $t('Mensajes 1 a 1:') }}</strong>
            {{ $t('la clave compartida se deriva con ECDH P-256 entre ambas personas y cada mensaje se cifra con AES-256-GCM autenticado.') }}
          </li>
        </ul>
        <p>
          <i18n-t keypath="acerca.cifradoNavegador">
            <template #api><code>Web Crypto</code></template>
          </i18n-t>
        </p>
      </div>
    </div>
    <div class="caja tarjeta-perfil fondo-perfil-atardecer dibujo-perfil-meeples">
      <p class="text-sm text-texto">
        {{ $t('¿Te gusta la animación de cargando? Pincha aquí para verla detenidamente: sabemos que no puedes disfrutarla porque cargamos la página muy rápido 😉') }}
      </p>
      <a :href="urlCarga" class="boton-principal mt-3">{{ $t('Ver la animación de carga') }}</a>
    </div>
  </section>
</template>
