# Playgamic

**Aplicación web:** https://hermenegildofoofur.github.io/playgamic/

Buscar y crear partidas de juegos de mesa cerca de ti, al estilo de Playtomic,
pero sin base de datos central: el perfil de cada persona vive en su propio
[remoteStorage](https://remotestorage.io/) y las partidas se publican en la
carpeta pública de su almacén, donde las lee el índice que cada cual elija.

Estado: **paso 6**: perfil público (nombre, ciudad, avatar), listas de juegos y
partidas en la parte pública del almacén de cada persona; el indexador guarda solo
el índice de usuarios y las referencias a las partidas. Lugares con OpenStreetMap,
juegos desde BoardGameGeek (búsqueda, colección y listas "tengo" / "quiero jugar" /
"no quiero jugar") y apuntes como documentos aparte.

## Dónde vive cada dato (sin duplicar)

En el almacén de cada persona, bajo `public/playgamic/` (lectura sin token):

- `jugador.json`: tarjeta pública (nombre, ciudad).
- `avatar.jpg`: foto de perfil.
- `juegos.json`: listas "tengo", "quiero jugar" y "no quiero jugar", con su prioridad.
- `partidas/<id>.json`: cada partida, escrita solo por quien la organiza.

En el almacén del servidor (`playgamic@remotestorage.eines.net`), con permiso:

- `playgamic/usuarios/<usuario>.json`: índice de usuarios.
- `public/playgamic/indice/<id>.json`: referencia a la partida (autor, id y ruta pública).
- `public/playgamic/apuntes/<idPartida>/<usuario>.json`: cada "me apunto", escrito por quien se apunta.
- `playgamic/bgg.json`: token de la API de BGG.

Los nombres y avatares de los jugadores se resuelven leyendo su tarjeta pública al
mostrar la partida; no se copian en cada partida. Cada avatar enlaza a su perfil
público, `/jugador/<servidor>/<usuario>`, que muestra la tarjeta y las listas
públicas de juegos de esa persona y se puede abrir sin conectar remoteStorage
(lectura anónima de `public/playgamic/…`). Las partidas y los perfiles tienen
botones para compartir: hoja del sistema, Telegram, WhatsApp o copiar enlace. En las fichas de partida se ven los avatares de quienes
juegan (anfitrión y apuntes) y tantos huecos como plazas libres queden.

## Identidad, partidas privadas, invitaciones y mensajes

- **Claves de identidad**: cada persona tiene ECDH P-256 (envolver claves) y ECDSA P-256
  (firmar). La privada vive en `playgamic/claves/identidad.json` de su almacén; la pública
  se publica en `public/playgamic/jugador.json` (`clavePublica`).
- **Partida privada**: documento cifrado AES-GCM con una clave aleatoria `Kp` en
  `public/playgamic/privadas/<id>.json` del almacén de quien organiza (dentro va todo,
  también `fueraPartida` y `fueraChat`). Cada persona con acceso guarda `Kp` en su parte
  privada: `playgamic/partidas-privadas/<id>.json`. El enlace de compartir lleva la clave
  en el fragmento: `/privada/<servidor>/<usuario>/<id>#k=<Kp>`.
- **Invitaciones**: cualquiera con acceso puede invitar; se cifra `Kp` con la clave pública
  de la persona y se deja en `public/playgamic/invitaciones/<claveInvitado>/` del indexador.
  Los miembros se registran en `public/playgamic/miembros/<id>/` para recibir rotaciones.
- **Echar a alguien**: el anfitrión rota `Kp` (versión nueva del documento) y reparte la
  clave nueva con sobres cifrados en `public/playgamic/privadas/<id>/llaves/<versión>/`
  de su almacén; el resto de miembros la recogen solos al abrir la app (`sincronizarLlaves`)
  sin reenviarles nada. Quien no tiene sobre en la versión nueva pierde el acceso.
- **Chat de partida**: registro en `public/playgamic/chats/<id>/mensajes/<epoca>/` del
  indexador (AES-GCM + firma del autor). La época 0 se deriva del id; al echar del chat, el
  anfitrión crea una época con clave aleatoria y reparte la bolsa completa en
  `public/playgamic/chats/<id>/llaves/<epoca>/` de su almacén: el expulsado conserva lo que
  ya leía (lo anterior) pero no recibe la clave nueva. Un miembro nuevo pide claves
  (`solicitudes/`) y cualquier miembro con ellas le deja una `bienvenidas/` cifrada; lee el
  historial entero. El chat solo aparece con sesión iniciada, también en partidas públicas.
- **Mensajes 1 a 1**: ECDH entre las claves de identidad de los dos → AES-GCM; cada mensaje
  cifrado va en la parte pública del almacén de quien escribe, en
  `public/playgamic/mensajes/<claveDestinatario>/`. “Seguir” guarda tu lista en
  `playgamic/siguiendo.json` (privado).

## Tu propio indexador y la credencial de BGG

La app apunta por defecto a `playgamic@remotestorage.eines.net` como almacén del
servidor (indexador), pero cada persona puede poner otro en «Conectar o cambiar
almacenes». El indexador es una cuenta de remoteStorage (por ejemplo en RemoteMongo)
a la que la app pide permiso `playgamic:rw`; en su parte privada guarda solo:

- `playgamic/usuarios/<usuario>.json` — alta de cada persona.
- `public/playgamic/indice/<id>.json` — referencia a cada partida (autor, id y ruta pública).
- `public/playgamic/apuntes/<idPartida>/<usuario>.json` — un documento por cada «me apunto».

Índice y apuntes van en la parte pública del indexador para que una partida
compartida (`/partida/<id>`) se pueda abrir sin cuenta, igual que el perfil
público; la app sigue leyendo también las rutas privadas antiguas si existen.

Los datos de cada jugador (perfil, avatar, juegos y partidas) viven en su propio
almacén, bajo `public/playgamic/`, que debe poder leerse sin token.

La API XML2 de BGG exige un token de aplicación registrada y no admite llamadas
anónimas. El token no está en el repositorio: para que la búsqueda y la importación
de BGG funcionen en tu despliegue, guarda el tuyo en el almacén del servidor como
`playgamic/bgg.json` con este contenido:

```json
{ "v": 1, "token": "TU_TOKEN_DE_BGG" }
```

(también sirve el token en texto plano o en un JSON con las claves `access_token`,
`api_key`, `key`…; se puede crear desde el panel de RemoteMongo). La app lo lee de
ahí y llama a BGG directamente desde el navegador (BGG manda cabeceras CORS). Si no
hay credencial, la búsqueda de juegos solo mira las listas locales de la persona.

Quien tenga permiso de lectura en ese almacén puede leer el token; si se filtra, se
regenera en BGG y se sustituye el documento en el almacén.

## Conexión con remoteStorage

Al entrar sin almacenes configurados, la app pide dos direcciones:

1. **Almacén del usuario** (`usuario@servidor`): ahí vivirá el perfil.
1. **Almacén del servidor** primero (el indexador: usuarios, referencias a partidas y apuntes). Se puede escribir otra dirección o pulsar «Usar el servidor por defecto» (`playgamic@remotestorage.eines.net`).
2. **Tu almacén** después: como ya sabemos el servidor por el paso anterior, basta con tu usuario (`tu-usuario`) y la app completa `tu-usuario@<servidor>`; si tu almacén está en otro servidor se escribe la dirección completa. La cuenta por defecto del almacén del servidor (`playgamic@…`) no se acepta como almacén personal. Si el servidor devuelve `rs_user` al volver del permiso (la cuenta que lo aceptó en un almacén compartido), la app la propone como tu usuario en el paso siguiente.

Para cada uno se descubre el servidor con WebFinger (`/.well-known/webfinger`),
se pide permiso con *authorization code* + PKCE (S256) para la carpeta
`playgamic` y la app muestra el enlace que hay que abrir en el mismo navegador
para concederlo. La contraseña se escribe en la página del servidor, nunca aquí.
El token se guarda en `localStorage` por almacén y se puede retirar en Ajustes o
en el panel del servidor.

## Idiomas

La interfaz usa `vue-i18n`. Los textos originales están en español y las traducciones viven en `src/idiomas/`:

- `src/idiomas/es/` y `src/idiomas/en/` contienen los fragmentos de cada zona de la app.
- Cada archivo exporta `{ idioma, mensajes }`; si hay varios del mismo idioma se mezclan solos.
- Para **añadir un idioma nuevo** basta con crear `src/idiomas/<código>.js` (por ejemplo `fr.js`) con `export default { idioma: 'fr', nombre: 'Français', mensajes: { 'Buscar Partida': 'Chercher une partie' } }`. Aparecerá automáticamente en el selector de Ajustes; lo que falte se muestra en español.
- El idioma elegido se guarda en `localStorage` (`playgamic:idioma`) y el español es el idioma de reserva.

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
