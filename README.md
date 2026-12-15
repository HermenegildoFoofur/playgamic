# Playgamic

Buscar y crear partidas de juegos de mesa cerca de ti, al estilo de Playtomic,
pero sin base de datos central: el perfil de cada persona vive en su propio
[remoteStorage](https://remotestorage.io/) y las partidas se publican en la
carpeta pública de su almacén, donde las lee el índice que cada cual elija.

Estado: **paso 5**: conexión con remoteStorage (almacén del usuario y almacén del
servidor), perfil editable (nombre, ciudad y avatar), juegos de mesa desde
BoardGameGeek (búsqueda, colección y listas "tengo" / "quiero jugar" / "no quiero
jugar") y partidas reales guardadas en el almacén del servidor, una por documento
en `playgamic/partidas/<id>.json`. Al crear una partida se eligen juegos de tus
listas o categorías; al buscar se puede filtrar por mis juegos o los que quiero
jugar, y las partidas con juegos de tu lista "no quiero jugar" salen al final.

## BoardGameGeek

La API XML2 de BGG exige un token de aplicación registrada y no admite llamadas
anónimas. El token no está en el repositorio: se guarda como documento
`playgamic/bgg.json` en el almacén compartido del servidor y la app lo lee de ahí
para llamar a BGG desde el navegador (BGG sí manda cabeceras CORS). Quien tenga
permiso de lectura en ese almacén puede leer el token; si se filtra, se regenera
en BGG y se sustituye el documento en el almacén. Las lista de juegos de cada persona viven en su
almacén, en `playgamic/juegos.json`.

## Conexión con remoteStorage

Al entrar sin almacenes configurados, la app pide dos direcciones:

1. **Almacén del usuario** (`usuario@servidor`): ahí vivirá el perfil.
2. **Almacén del servidor** (por defecto `playgamic@remotestorage.eines.net`): ahí se publican las partidas.

Para cada uno se descubre el servidor con WebFinger (`/.well-known/webfinger`),
se pide permiso con *authorization code* + PKCE (S256) para la carpeta
`playgamic` y la app muestra el enlace que hay que abrir en el mismo navegador
para concederlo. La contraseña se escribe en la página del servidor, nunca aquí.
El token se guarda en `localStorage` por almacén y se puede retirar en Ajustes o
en el panel del servidor.

## Cómo se compila y publica

- Vue 3 + Vite (Vue empaquetado en el build, nada de CDN) y Tailwind 4.
- El repositorio se publica en GitHub Pages con GitHub Actions
  (`.github/workflows/deploy.yml`): cada push a `main` instala dependencias,
  compila con `npm run build` y despliega `dist/`.
- Por defecto se sirve en `/<nombre-del-repo>/`. Si se publica en un dominio
  propio (por ejemplo con un `CNAME`), define la variable del repositorio
  `BASE_PATH=/` en *Settings → Secrets and variables → Actions → Variables*.

## En local

```bash
npm install
npm run dev      # servidor de desarrollo
npm run build    # genera dist/
npm run preview  # sirve dist/
```

## Estructura

```
index.html            punto de entrada (tema antes de pintar, iconos, manifiesto)
src/main.js           arranque de Vue
src/router.js         vistas con rutas limpias; el build genera 404.html para recargar en Pages
src/estado.js         estado y partidas de ejemplo
src/estilos.css       Tailwind 4 y paleta de la casa (claro/oscuro)
src/vistas/           Buscar, Partida, Crear, Perfil, Ajustes
public/               iconos y manifiesto
```

## Licencia

AGPL-3.0-or-later. Ver `LICENSE`.
