# El almacén del servidor (indexador)

Playgamic no tiene un servidor de aplicación propio: la web se sirve estática
desde GitHub Pages y los datos de cada persona viven en su almacén de
[remoteStorage](https://remotestorage.io/). El **almacén del servidor** (o
*indexador*) es solo otro almacén de remoteStorage que la app usa para poner en
común lo mínimo necesario: quién está dado de alta, referencias a las partidas
públicas, apuntes, invitaciones cifradas, avisos de mensajes y membresías.

Por defecto la app apunta a `playgamic@remotestorage.eines.net`, pero
**cualquiera puede montar su propio almacén indexador** y usar la dirección que
quiera en *Conectar o cambiar almacenes*. No está hardcodeado ningún dato de
Playgamic en un servidor propietario.

## Montar tu propio servidor remoteStorage

Puedes usar cualquier implementación compatible con remoteStorage. Algunas
referencias oficiales:

- [remoteStorage](https://remotestorage.io/) — proyecto y especificación.
- [Primeros pasos](https://remotestorage.io/get.html) y
  [lista de servidores](https://remotestorage.io/servers.html).
- [Documentación de rs.js](https://remotestorage.io/rs.js/docs/), la librería
  cliente de remoteStorage.
- [remotestorage/remotestorage-server](https://github.com/remotestorage/remotestorage-server)
  — comportamiento HTTP base de un servidor remoteStorage.
- [Organización remoteStorage en GitHub](https://github.com/remotestorage).
- [Borrador de la especificación remoteStorage 1.0](https://datatracker.ietf.org/doc/html/draft-dejong-remotestorage).

### Con RemoteMongo

Si no quieres montar la infraestructura desde cero, puedes usar
**[RemoteMongo](https://github.com/HermenegildoFoofur/RemoteMongo)**, un servidor
remoteStorage con MongoDB en el que cada usuario tiene su almacén y concede
permisos por carpeta. Es la opción que usamos habitualmente:

1. Sigue las instrucciones de su repositorio para levantar RemoteMongo (o usa
   una instancia ya disponible).
2. Crea una cuenta para el indexador, por ejemplo `playgamic@tu-dominio`, o usa
   una cuenta propia dedicada.
3. En el grupo del indexador crea el almacén `playgamic+config` con permiso de
   solo lectura para los usuarios y de escritura para los administradores que
   determines en el servidor. Dentro guarda `playgamic-config/bgg.json` (token
   de BGG) y `playgamic-config/admins.json` (array de direcciones de
   administradores).
4. En Playgamic, al conectar, escribe esa dirección en **Almacén del servidor**
   (o pulsa «Usar el servidor por defecto» solo si quieres el de
   `playgamic@remotestorage.eines.net`). Después conecta tu almacén personal;
   la app pedirá permiso `playgamic:rw` y lectura de
   `@playgamic+config/playgamic-config:r`. Para administrar, pulsa en Ajustes
   **Acceder como administrador**; pedirá `@playgamic+config/playgamic-config:rw`
   y el servidor solo lo concederá si tu cuenta tiene escritura en ese almacén.

### Qué debe cumplir cualquier servidor

- **Descubrimiento WebFinger**: `GET https://<servidor>/.well-known/webfinger?resource=acct:<usuario>@<servidor>`
  debe devolver un enlace `rel="remotestorage"` con su `href` y su
  `auth-endpoint` (o la propiedad equivalente de OAuth).
- **Autorización OAuth 2.0 con Authorization Code + PKCE (S256)**. La app pide
  el scope `playgamic:rw` para los datos y `@playgamic+config/playgamic-config:r`
  para leer la configuración del servidor en el almacén `playgamic+config`. La
  escritura de esa configuración se pide solo al pulsar **Acceder como
  administrador** en Ajustes. La contraseña se escribe siempre en la página del
  servidor, nunca por Playgamic. El token se guarda en `localStorage` del
  navegador por almacén (`playgamic:almacenes`).
- **Carpeta pública `public/` legible sin token** (al menos
  `public/playgamic/…`), con CORS abierto para que la app de GitHub Pages pueda
  leer partidas, perfiles y avisos de otros almacenes directamente desde el
  navegador.
- **WebFinger y OAuth disponibles por HTTPS**.
- El `redirect_uri` es la URL base donde esté publicada esta app (por ejemplo
  `https://hermenegildofoofur.github.io/playgamic/`).
- No hace falta ninguna API propia de Playgamic: la app habla remoteStorage
  directamente.

## Credencial de BGG

La API XML2 de BoardGameGeek exige un token de aplicación registrada y no admite
llamadas anónimas. No hay ningún token en el repositorio. Para que la búsqueda y
la importación de colecciones funcionen en tu despliegue, guarda el tuyo en el
almacén de configuración `playgamic+config` como `playgamic-config/bgg.json`
(la app lo lee con el scope de solo lectura):

```json
{ "v": 1, "token": "TU_TOKEN_DE_BGG" }
```

También se acepta el token en texto plano o en un JSON con las claves
`access_token`, `api_key`, `key`… (se puede crear desde el panel de
RemoteMongo). La app lo lee de ahí y llama a BGG directamente desde el
navegador. Si no hay credencial, la búsqueda de juegos solo mira las listas
locales de la persona.

> **Privacidad:** `playgamic-config/bgg.json` está en el almacén
> `playgamic+config`, fuera de la parte pública: sin token no se lee. Los
> usuarios de la app tienen solo lectura de ese almacén; la escritura queda para
> los administradores que autorice el servidor. Si el token se filtra,
> regenéralo en BGG y sustitúyelo.

## Cómo funciona por dentro este almacén

El permiso `playgamic:rw` da acceso a dos zonas del almacén:

- `playgamic/` — parte privada (requiere token).
- `public/playgamic/` — parte pública (lectura anónima).

### Parte privada

| Ruta | Contenido |
| --- | --- |
| `playgamic/usuarios/<claveUsuario>.json` | Alta de la persona en el índice: `v`, `direccion`, `alta`. |
| `playgamic/indice/<id>.json` | **Ruta antigua** de referencia de partida; se sigue leyendo y se migra a la pública. |
| `playgamic/apuntes/<id>/<claveUsuario>.json` | **Ruta antigua** de apunte; se sigue leyendo y se migra a la pública. |

En el almacén de configuración `playgamic+config` viven:

| Ruta | Contenido |
| --- | --- |
| `playgamic-config/bgg.json` | Token opcional de BoardGameGeek. |
| `playgamic-config/admins.json` | Array de direcciones de administradores. |

`claveUsuario(direccion)` es la dirección en minúsculas sustituyendo cualquier
carácter que no sea `a-z`, `0-9` por `_` y quitando guiones bajos al principio
y al final (por ejemplo `ana@ejemplo.org` → `ana_ejemplo_org`).

### Parte pública

| Ruta | Contenido |
| --- | --- |
| `public/playgamic/indice/<id>.json` | Referencia a una partida: `v`, `id`, `autor`, `ruta` (`public/playgamic/partidas/<id>.json`), `creada`. El documento real de la partida vive en el almacén de quien la organiza. |
| `public/playgamic/apuntes/<id>/<claveUsuario>.json` | Apunte de una persona en una partida (`v`, `partida`, `autor`, `creado`). |
| `public/playgamic/invitaciones/<claveInvitado>/<archivo>.json` | Invitación cifrada a una partida privada (`tipo: "invitacion"`, `partida`, `anfitrion`, `creada`, `de`, `para`, `sobre`). Solo la abre la persona invitada. |
| `public/playgamic/miembros/<id>/<claveUsuario>.json` | Miembro con acceso a una partida privada, para repartir rotaciones de clave (`v`, `partida`, `autor`, `anfitrion`, `creado`). |
| `public/playgamic/chats/<id>/miembros/<claveUsuario>.json` | Miembro de un chat de partida (`v`, `sala`, `autor`, `desde`). |
| `public/playgamic/chats/<id>/mensajes/<epoca>/<archivo>.json` | Mensaje de chat cifrado y firmado: `v`, `tipo`, `sala`, `epoca`, `autor`, `enviado`, `iv`, `datos`, `firma`. `autor` va en claro para poder verificar la firma; el texto va cifrado con AES-256-GCM. |
| `public/playgamic/chats/<id>/solicitudes/<claveUsuario>.json` | Petición de claves de una época del chat (`v`, `sala`, `autor`, …). |
| `public/playgamic/chats/<id>/bienvenidas/<claveAutor>/<claveUsuario>.json` | Sobre de bienvenida con las claves del chat para una persona nueva. |
| `public/playgamic/avisos/<claveDestinatario>/<claveRemitente>.json` | Puntero de mensaje directo para que el destinatario sepa quién le escribe (`v`, `de`, `enviado`); el mensaje cifrado está en el almacén de quien lo envía. |
| `public/playgamic/seguidores/<claveSeguido>/<claveSeguidor>.json` | Registro de seguimiento (`v`, `de`, `a`, `alias`, `desde`). |
| `public/playgamic/siguiendo/<claveSeguidor>/<claveSeguido>.json` | El mismo registro indexado por seguidor para listar a quién sigue cada persona. |

### Lo que NO vive en el almacén del servidor

Para que la app siga sin base de datos central, estos datos se quedan en el
almacén personal de cada persona (o en el de quien organiza):

- Perfil público, avatar, listas de juegos y partidas públicas.
- Partidas privadas, sus claves `Kp`, sobres de rotación y mensajes 1 a 1
  cifrados.
- Claves de identidad, claves de chats, `playgamic/siguiendo.json` y las
  ubicaciones privadas.

El [README](../README.md) tiene el mapa completo de los almacenes personales.

## Consultas que hace la app

- Al abrir, con el token del servidor: lista `public/playgamic/indice/` y
  `public/playgamic/apuntes/…` y lee referencias.
- Para mostrar una partida o un perfil: lee `public/playgamic/partidas/<id>.json`
  o `public/playgamic/jugador.json` del almacén de su autor **sin token**.
- Para avisos y chats: lee `public/playgamic/avisos/<miClave>/` y
  `public/playgamic/chats/…` del indexador; los secretos siguen cifrados.

Clonea o despliega tu propio indexador cuando quieras; no hay ningún dato de
Playgamic atado a `playgamic@remotestorage.eines.net` que impida usar otro.
