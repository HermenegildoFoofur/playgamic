import { rs, borrar, leerJson, listarEntradas, SERVIDOR_POR_DEFECTO } from './rs.js'
import { t } from './i18n.js'

// Borrado de cuenta en dos niveles:
// 1) solo lo que la app indexa de mí en el almacén del servidor (mi almacén
//    personal y su parte pública no se tocan);
// 2) también todos los datos de mi almacén (parte pública y privada).

function clave(direccion) {
  return String(direccion || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
}

function miDireccion() {
  return String(rs.almacenes.usuario?.direccion || '').toLowerCase()
}

async function borrarSiExiste(ambito, ruta, stats) {
  try {
    const r = await borrar(ambito, ruta)
    if (r && r.borrado) stats.borrados += 1
    return true
  } catch (e) {
    stats.errores.push(ruta)
    return false
  }
}

async function recorrer(ambito, carpeta, fn, stats, profundidad = 0) {
  if (profundidad > 8) return
  let entradas
  try {
    entradas = await listarEntradas(ambito, carpeta)
  } catch (e) {
    stats.errores.push(carpeta)
    return
  }
  for (const nombre of entradas.archivos) {
    try {
      await fn(`${carpeta}/${nombre}`, nombre)
    } catch (e) {
      stats.errores.push(`${carpeta}/${nombre}`)
    }
  }
  for (const sub of entradas.carpetas) {
    await recorrer(ambito, `${carpeta}/${sub}`, fn, stats, profundidad + 1)
  }
}

async function borrarCarpetaEntera(ambito, carpeta, stats) {
  await recorrer(ambito, carpeta, async (ruta) => {
    await borrarSiExiste(ambito, ruta, stats)
  }, stats)
}

async function docDe(ambito, ruta) {
  try {
    const { documento } = await leerJson(ambito, ruta)
    return documento && typeof documento === 'object' ? documento : null
  } catch (e) {
    return null
  }
}

// Solo lo relativo a mí en el almacén del servidor (indexador).
async function borrarRastroDelServidor(mi, stats) {
  const k = clave(mi)
  const S = 'servidor'

  // Alta de usuario en el índice de personas.
  await borrarSiExiste(S, `playgamic/usuarios/${k}.json`, stats)

  // Referencias de partidas que yo organicé (índice nuevo y antiguo).
  for (const carpeta of ['public/playgamic/indice', 'playgamic/indice']) {
    await recorrer(S, carpeta, async (ruta) => {
      const doc = await docDe(S, ruta)
      if (doc && String(doc.autor || '').toLowerCase() === mi) await borrarSiExiste(S, ruta, stats)
    }, stats)
  }

  // Mis apuntes en partidas (nuevos y antiguos), dentro de cualquier partida.
  for (const carpeta of ['public/playgamic/apuntes', 'playgamic/apuntes']) {
    await recorrer(S, carpeta, async (ruta, nombre) => {
      if (nombre === `${k}.json`) return borrarSiExiste(S, ruta, stats)
      const doc = await docDe(S, ruta)
      if (doc && String(doc.autor || '').toLowerCase() === mi) await borrarSiExiste(S, ruta, stats)
    }, stats)
  }

  // Buzón de avisos propio y avisos que yo dejé en el de otras personas.
  await borrarCarpetaEntera(S, `public/playgamic/avisos/${k}`, stats)
  await recorrer(S, 'public/playgamic/avisos', async (ruta, nombre) => {
    if (nombre === `${k}.json`) await borrarSiExiste(S, ruta, stats)
  }, stats)

  // Invitaciones dirigidas a mí.
  await borrarCarpetaEntera(S, `public/playgamic/invitaciones/${k}`, stats)

  // Seguimientos: quito los documentos donde aparezco como quien sigue o seguido.
  for (const carpeta of ['public/playgamic/siguiendo', 'public/playgamic/seguidores']) {
    await recorrer(S, carpeta, async (ruta) => {
      const doc = await docDe(S, ruta)
      if (!doc) return
      const de = String(doc.de || '').toLowerCase()
      const a = String(doc.a || '').toLowerCase()
      if (de === mi || a === mi) await borrarSiExiste(S, ruta, stats)
    }, stats)
  }

  // Miembros de partidas privadas.
  await recorrer(S, 'public/playgamic/miembros', async (ruta, nombre) => {
    if (nombre === `${k}.json`) await borrarSiExiste(S, ruta, stats)
    else {
      const doc = await docDe(S, ruta)
      if (doc && String(doc.autor || '').toLowerCase() === mi) await borrarSiExiste(S, ruta, stats)
    }
  }, stats)

  // Chats de partida: miembresía, solicitudes, bienvenidas y mis mensajes.
  await recorrer(S, 'public/playgamic/chats', async (ruta, nombre) => {
    const esMensaje = ruta.includes('/mensajes/')
    if (esMensaje) {
      const doc = await docDe(S, ruta)
      if (doc && String(doc.autor || '').toLowerCase() === mi) await borrarSiExiste(S, ruta, stats)
      return
    }
    if (nombre === `${k}.json`) {
      await borrarSiExiste(S, ruta, stats)
      return
    }
    const doc = await docDe(S, ruta)
    if (doc && String(doc.autor || '').toLowerCase() === mi) await borrarSiExiste(S, ruta, stats)
  }, stats)
}

export async function borrarCuenta({ tambienAlmacen = false } = {}) {
  const mi = miDireccion()
  if (!mi || !rs.almacenes.usuario?.token) throw new Error(t('No hay almacén de usuario conectado.'))
  if (!rs.almacenes.servidor?.token) throw new Error(t('No hay almacén del servidor conectado.'))
  const stats = { borrados: 0, errores: [] }

  await borrarRastroDelServidor(mi, stats)

  if (tambienAlmacen) {
    // Archivos conocidos primero (por si el listado de carpetas no los devuelve).
    for (const ruta of [
      'public/playgamic/jugador.json',
      'public/playgamic/avatar.jpg',
      'public/playgamic/juegos.json',
      'playgamic/perfil.json',
      'playgamic/avatar.jpg',
      'playgamic/juegos.json',
      'playgamic/siguiendo.json',
      'playgamic/ubicaciones.json',
      'playgamic/claves/identidad.json',
      'playgamic/chats/mios.json',
    ]) {
      await borrarSiExiste('usuario', ruta, stats)
    }
    // Resto del almacén propio: todo lo de esta app, público y privado.
    await borrarCarpetaEntera('usuario', 'public/playgamic', stats)
    await borrarCarpetaEntera('usuario', 'playgamic', stats)
  }

  return stats
}
