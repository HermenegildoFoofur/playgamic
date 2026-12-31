# Playgamic

**🎲 Playgamic — busca y crea partidas de juegos de mesa cerca de ti:** fecha, hora, lugar en OpenStreetMap y número de jugadores; tu perfil y tus juegos (de BoardGameGeek) en tu remoteStorage y las partidas en el almacén del servidor que elijas.

🌐 **Aplicación web:** https://hermenegildofoofur.github.io/playgamic/  
💾 **Código:** https://github.com/HermenegildoFoofur/playgamic (público, AGPL-3.0)

Buscar y crear partidas de juegos de mesa cerca de ti, al estilo de Playtomic,
pero sin base de datos central: el perfil de cada persona vive en su propio
[remoteStorage](https://remotestorage.io/) y las partidas se publican en la
carpeta pública de su almacén, donde las leen los índices que cada cual elija.

La app está publicada como PWA instalable (Vue 3 + Vite + Tailwind 4), se
publica en GitHub Pages y funciona sin servidor de aplicación propio. Incluye
perfil público con avatar y fondos, listas de juegos de BoardGameGeek,
partidas públicas y privadas, invitaciones, amistades y seguimiento,
mensajes directos, chat cifrado por partidas, notificaciones del navegador,
selector de idioma (español e inglés, extensible) y borrado de cuenta.

## Dónde vive cada dato (sin duplicar)

Playgamic usa **dos almacenes de remoteStorage por persona**:

1. **Tu almacén**: tus datos personales y las partidas que organizas.
2. **Almacén del servidor (indexador)**: solo referencias y avisos para que la
   app pueda buscar y conectaros. Por defecto es
   `playgamic@remotestorage.eines.net`, pero puedes usar otro.

### En tu almacén

Parte pública (`public/playgamic/`, legible sin token):

- `jugador.json`: tarjeta pública (`nombre`, `ciudad`, avatar y fondos, y
  `clavePublica` de identidad).
- `avatar.jpg`: foto de perfil.
- `juegos.json`: listas «tengo», «quiero jugar» y «no quiero jugar», con su
  prioridad.
- `partidas/<id>.json`: cada partida pública, escrita solo por quien la
  organiza.
- `privadas/<id>.json`: sobre cifrado de cada partida privada que organizas
  (incluye listas de expulsados).
- `privadas/<id>/llaves/<version>/<huella>.json`: sobres cifrados de la clave
  `Kp` para repartir/rotar el acceso a una partida privada.
- `mensajes/<claveDestinatario>/<archivo>.json`: mensajes directos cifrados
  escritos por ti.
- `chats/<id>/llaves/<epoca>/<huella>.json`: sobres de claves de chat de las
  partidas en las que participas (se leen con tu clave privada).

Parte privada (`playgamic/`, requiere token):

- `claves/identidad.json`: tus claves privada/pública de identidad (ECDH y
  ECDSA P-256).
- `partidas-privadas/<id>.json`: metadatos locales de cada partida privada con
  acceso (clave `Kp`, anfitrión, versión, rol).
- `chats/<id>.json`: claves de cada época de un chat; `chats/mios.json`: índice
  de chats para avisos.
- `siguiendo.json`: lista de personas a las que sigues.
- `ubicaciones.json`: sitios guardados y último lugar desde el que buscas.
- Se siguen leyendo las rutas antiguas `perfil.json`, `avatar.jpg` y
  `juegos.json` si existen.

Los archivos públicos de tu almacén deben poder leerse sin token; solo lo que
decides publicar (perfil, juegos, partidas públicas, sobres cifrados) queda ahí.

### En el almacén del servidor (indexador)

Aquí solo viven referencias y avisos: usuarios indexados, referencias a
partidas, apuntes, invitaciones cifradas, membresías, avisos de mensajes y
seguimientos. El detalle completo de rutas, cómo montar tu propio servidor
remoteStorage y cómo funciona por dentro está en
**[docs/ALMACEN_SERVIDOR.md](docs/ALMACEN_SERVIDOR.md)**.

### Configuración del servidor y administradores

En el almacén del servidor hay una carpeta `playgamic-config/` con la
configuración compartida. Los usuarios normales la leen con el scope de solo
lectura (`@playgamic/playgamic-config:r` en el servidor combinado de Playgamic;
en una cuenta remoteStorage estándar, al conectar la cuenta del servidor se
piden `playgamic:rw` y `playgamic-config:r`). Solo las cuentas incluidas en la
lista de administradores reciben el scope de escritura
(`@playgamic/playgamic-config:rw` o `playgamic-config:rw`, según el caso) y ven
la sección **Configuración del servidor** en Ajustes.

Antes de conectar la primera cuenta de administrador hay que crear a mano, en
el panel del almacén del servidor, el documento
**`playgamic-config/admins.json`** con la lista de administradores iniciales:

```json
{ "v": 1, "admins": ["persona@servidor"] }
```

Sustituye `persona@servidor` por la dirección completa de quien administre la
instalación (se pueden poner varias). También se acepta un array JSON simple:
`["persona@servidor", "otra@servidor"]`. Sin este archivo la app sigue
funcionando, pero no habrá ningún administrador con permiso de escritura.

La credencial de BoardGameGeek que usa la app se guarda en
**`playgamic-config/bgg.json`** dentro de ese mismo almacén del servidor:

```json
{ "v": 1, "token": "TU_TOKEN_DE_BGG" }
```

Se puede crear también desde el panel del almacén del servidor o, ya con una
cuenta administradora conectada, editando el token desde Ajustes →
Configuración del servidor. La ruta antigua `playgamic/bgg.json` se sigue
leyendo como respaldo.

## Privacidad y criptografía

- **Identidad**: par ECDH P-256 para envolver claves y par ECDSA P-256/SHA-256
  para firmar. La privada vive en `playgamic/claves/identidad.json`; la pública
  se publica en `public/playgamic/jugador.json`.
- **Partidas privadas**: AES-256-GCM con clave aleatoria `Kp` y datos
  autenticados; `Kp` viaja a cada invitado en un sobre ECDH cifrado y firmado
  con ECDSA. Al expulsar a alguien se rota la clave.
- **Chats de partida**: mensajes AES-256-GCM por época y firmados con ECDSA;
  las claves de época se reparten con sobres ECDH firmados.
- **Mensajes 1 a 1**: clave derivada por ECDH P-256 entre ambas personas y
  cifrado AES-256-GCM autenticado.
- **Conexión**: autorización OAuth con Authorization Code + PKCE (S256), scope
  `playgamic:rw`. La contraseña se escribe en el servidor, nunca en Playgamic;
  el token se guarda en `localStorage` por almacén.

## Conexión con remoteStorage

Al entrar sin almacenes configurados, la app pide dos direcciones:

1. **Almacén del servidor** (indexador): puedes escribir otra dirección o
   pulsar «Usar el servidor por defecto» (`playgamic@remotestorage.eines.net`).
2. **Tu almacén**: si está en el mismo servidor basta tu usuario
   (`tu-usuario`) y la app completa `tu-usuario@<servidor>`; si está en otro
   servidor se escribe la dirección completa. La cuenta por defecto del
   almacén del servidor (`playgamic@…`) no se acepta como almacén personal. Si
   el servidor devuelve `rs_user` al volver del permiso, la app lo propone
   como tu usuario en el paso siguiente.

Para cada almacén se descubre el servidor con WebFinger
(`/.well-known/webfinger`), se pide permiso con Authorization Code + PKCE para
la carpeta `playgamic` y se abre en el mismo navegador el enlace de la página
del servidor para concederlo. La app no usa servidor ni base de datos propios.

## Idiomas

La interfaz usa `vue-i18n`. Las claves de partida están en español y las
traducciones viven en `src/idiomas/`:

- `src/idiomas/es/` y `src/idiomas/en/` contienen los fragmentos por zona de la
  app. Cada archivo exporta `{ idioma, mensajes }`; los del mismo idioma se
  mezclan solos.
- La primera vez se detecta el idioma del navegador y se pregunta cuál usar;
  se guarda en `localStorage` (`playgamic:idioma`) y se puede cambiar en
  **Ajustes**. El español es el idioma de reserva.
- Para **añadir un idioma nuevo** basta crear `src/idiomas/<código>.js` (por
  ejemplo `fr.js`) con
  `export default { idioma: 'fr', nombre: 'Français', mensajes: { ... } }`.
  Aparecerá automáticamente en el selector; lo que falte se muestra en español.

## Cómo se compila y publica

- Vue 3 + Vite (empaquetado en el build, nada de CDN) y Tailwind 4.
- El repositorio se publica en GitHub Pages con GitHub Actions
  (`.github/workflows/deploy.yml`): cada push a `main` instala dependencias,
  compila con `npm run build` y despliega `dist/`.
- Por defecto se sirve en `/<nombre-del-repo>/`. Para publicar en un dominio
  propio con `CNAME`, define la variable de repositorio `BASE_PATH=/` en
  *Settings → Secrets and variables → Actions → Variables*.

## En local

```bash
npm install
npm run dev      # servidor de desarrollo
npm run build    # genera dist/
npm run preview  # sirve dist/
```

## Estructura

```
index.html               punto de entrada (tema antes de pintar, iconos, manifiesto)
src/main.js              arranque de Vue, i18n y router
src/router.js            rutas limpias; el build genera 404.html para Pages
src/estado.js            estado de filtros/ubicación y utilidades de fechas
src/i18n.js              carga de idiomas y cambio de idioma
src/idiomas/             textos es/en (y nuevos idiomas por archivo)
src/componentes/         tarjetas, chat, botones de compartir, selector de idioma…
src/vistas/              Buscar, Partida, Privada, Crear, Perfil, Jugador, Comunidad,
                         Mensaje, Ajustes, Conectar y Acerca de
src/assets/              ilustraciones SVG de fondos, avatares y cabecera
public/                  iconos, manifiesto y service worker de la PWA
docs/ALMACEN_SERVIDOR.md guía del almacén indexador y cómo montar el tuyo
```

## Licencia

AGPL-3.0-or-later. Ver `LICENSE`.
