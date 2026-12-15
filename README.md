# Playgamic

Buscar y crear partidas de juegos de mesa cerca de ti, al estilo de Playtomic,
pero sin base de datos central: el perfil de cada persona vive en su propio
[remoteStorage](https://remotestorage.io/) y las partidas se publican en la
carpeta pública de su almacén, donde las lee el índice que cada cual elija.

Estado: **paso 1**, esqueleto de la interfaz con datos de ejemplo. Todavía no
hay conexión con remoteStorage ni con BoardGameGeek.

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
