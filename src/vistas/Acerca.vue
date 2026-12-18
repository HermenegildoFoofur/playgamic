<template>
  <section class="pila-ancha">
    <div class="caja tarjeta-perfil fondo-perfil-bosque dibujo-perfil-meeples tarjeta-comunidad">
      <h1 class="text-xl font-bold">Acerca de Playgamic</h1>
      <p class="ayuda mt-1">
        Playgamic es una aplicación para buscar y organizar partidas de juegos de mesa con gente cercana.
        No hay una base de datos central: cada persona guarda lo suyo en su propio almacén de remoteStorage
        y decide qué comparte.
      </p>
    </div>

    <div class="caja">
      <h2 class="text-lg font-bold">Nuestra filosofía</h2>
      <div class="mt-3 space-y-3 text-sm text-texto">
        <p>
          <strong>Cada persona es dueña de sus datos.</strong> Tu perfil, tus juegos, tus partidas y tus mensajes
          viven en tu almacén, bajo tu control. No te pedimos una cuenta en un servidor nuestro ni vendemos ni
          rastreamos tu información; tú concedes los permisos y puedes retirarlos cuando quieras.
        </p>
        <p>
          <strong>Creemos en el software libre.</strong> Playgamic se publica bajo licencia AGPL-3.0: su código
          es abierto, se puede auditar, mejorar y compartir. Queremos que la herramienta esté al servicio de quien
          la usa, no al revés.
        </p>
        <p>
          Si tienes una idea, una sugerencia o un fallo que contar, escríbelo en GitHub. Las mejoras de la comunidad
          ayudan a que Playgamic siga creciendo.
        </p>
      </div>
      <div class="mt-4 flex flex-wrap gap-2">
        <a
          href="https://github.com/HermenegildoFoofur/playgamic/issues"
          target="_blank"
          rel="noopener noreferrer"
          class="boton-principal"
        ><i class="fa-brands fa-github" aria-hidden="true"></i> Sugerencias y mejoras en GitHub</a>
        <a
          href="https://github.com/HermenegildoFoofur/playgamic"
          target="_blank"
          rel="noopener noreferrer"
          class="boton-suave"
        ><i class="fa-solid fa-code" aria-hidden="true"></i> Código fuente</a>
      </div>
    </div>

    <div class="caja">
      <h2 class="text-lg font-bold">Privacidad y criptografía</h2>
      <div class="mt-3 space-y-3 text-sm text-texto">
        <p>
          La conexión con tu almacén usa autorización OAuth con PKCE (S256). La contraseña de tu cuenta
          nunca pasa por Playgamic: solo se guarda en tu navegador el permiso que concedes al almacén.
        </p>
        <ul class="list-disc space-y-2 pl-5">
          <li>
            <strong>Identidad:</strong> cada persona tiene un par de claves <strong>ECDH P-256</strong> para
            intercambiar claves y un par <strong>ECDSA P-256</strong> (SHA-256) para firmar. La clave privada
            se queda en la parte privada de tu almacén; la pública se publica en tu tarjeta.
          </li>
          <li>
            <strong>Partidas privadas:</strong> el contenido viaja cifrado con <strong>AES-256-GCM</strong>,
            con IV aleatorio y datos autenticados. La clave de la partida se reparte a cada invitado mediante
            un sobre cifrado con ECDH P-256 y firmado con ECDSA; al expulsar a alguien se rota la clave.
          </li>
          <li>
            <strong>Chats de partida:</strong> los mensajes se cifran con AES-256-GCM por época y van firmados
            con ECDSA; las claves de cada época también se reparten con sobres ECDH firmados.
          </li>
          <li>
            <strong>Mensajes 1 a 1:</strong> la clave compartida se deriva con ECDH P-256 entre ambas personas
            y cada mensaje se cifra con AES-256-GCM autenticado.
          </li>
        </ul>
        <p>
          Todo el cifrado se hace en tu navegador con la API criptográfica estándar (<code>Web Crypto</code>).
          Lo que publicas en tu perfil, tus juegos y las partidas públicas sí es accesible anónimamente
          para que la app funcione sin cuentas centrales; lo privado y los mensajes solo los abre quien tiene la clave.
        </p>
      </div>
    </div>
  </section>
</template>
