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
3. Crea además un **almacén de configuración** separado del de datos: en el
   grupo `playgamic`, el almacén `config` (`playgamic+config@tu-dominio`). Deja
   su permiso de entrada en **solo lectura** y añade como miembros con
   escritura solo a los administradores. Así los usuarios pueden leer la
   configuración, pero aunque cambien el scope a `:rw` en la URL de OAuth el
   servidor comprueba su permiso real sobre ese almacén y lo rechaza.
4. Desde su panel crea dentro del almacén de configuración el documento
   `playgamic-config/bgg.json` si quieres que la búsqueda e importación de
   BoardGameGeek funcione en tu instalación (ver más abajo). Es privado: sin
   token no se puede leer.
5. En Playgamic, al conectar, escribe la dirección del almacén de datos en
   **Almacén del servidor** (o pulsa «Usar el servidor por defecto» solo si
   quieres el de `playgamic@remotestorage.eines.net`). Después conecta tu
   almacén personal; la app pedirá permiso `playgamic:rw` a ambos y lectura de
   `playgamic-config` en el almacén de configuración.

### Qué debe cumplir cualquier servidor

- **Descubrimiento WebFinger**: `GET https://<servidor>/.well-known/webfinger?resource=acct:<usuario>@<servidor>`
  debe devolver un enlace `rel="remotestorage"` con su `href` y su
  `auth-endpoint` (o la propiedad equivalente de OAuth).
- **Autorización OAuth 2.0 con Authorization Code + PKCE (S256)**. La app pide
  el scope `playgamic:rw` para los datos y lectura del almacén de configuración
  `playgamic+config` (`@playgamic+config/playgamic-config:r` en el servidor
  combinado; `playgamic-config:r` al conectar la cuenta del servidor en
  remoteStorage estándar). La escritura de la configuración queda para los
  administradores de ese almacén. La contraseña se escribe siempre en la página
  del servidor, nunca por Playgamic. El token se guarda en `localStorage` del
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
almacén de configuración (`playgamic+config@tu-dominio`) como
`playgamic-config/bgg.json`, en su carpeta privada `playgamic-config` (los
usuarios piden permiso de solo lectura sobre ese almacén):

```json
{ "v": 1, "token": "TU_TOKEN_DE_BGG" }
```

También se acepta el token en texto plano o en un JSON con las claves
`access_token`, `api_key`, `key`… (se puede crear desde el panel de
RemoteMongo). La app lo lee de ahí y llama a BGG directamente desde el
navegador. Si no hay credencial, la búsqueda de juegos solo mira las listas
locales de la persona.

> **Privacidad:** `playgamic-config/bgg.json` no es público: sin token no se
> puede leer. Cualquiera que tenga permiso de lectura sobre el almacén de
> configuración (los usuarios de la app lo piden) puede leerlo; no lo guardes en
> el almacén de datos, donde los usuarios tienen escritura. Si el token se
> filtra, regenéralo en BGG y sustituye el documento.

## Cómo funciona por dentro este almacén

El permiso `playgamic:rw` da acceso a dos zonas del almacén de datos:

- `playgamic/` — parte privada (requiere token).
- `public/playgamic/` — parte pública (lectura anónima).

La configuración vive en otro almacén (`playgamic+config@…`), con su propio
permiso: `playgamic-config:r` para los usuarios y escritura solo para los
administradores. No se puede leer sin token. La app guarda el `configHref` del
token combinado para leer `playgamic-config/bgg.json` directamente de ese
almacén.

### Parte privada

| Ruta | Contenido |
| --- | --- |
| `playgamic/usuarios/<claveUsuario>.json` | Alta de la persona en el índice: `v`, `direccion`, `alta`. |
| `playgamic/indice/<id>.json` | **Ruta antigua** de referencia de partida; se sigue leyendo y se migra a la pública. |
| `playgamic/apuntes/<id>/<claveUsuario>.json` | **Ruta antigua** de apunte; se sigue leyendo y se migra a la pública. |

La credencial de BGG vive fuera del almacén de datos, en el de configuración:

| Ruta | Contenido |
| --- | --- |
| `playgamic-config/bgg.json` (en `playgamic+config`) | Token opcional de BoardGameGeek; se lee con permiso de solo lectura sobre ese almacén (ver arriba). |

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
