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
  </section>
</template>
