import { reactive } from 'vue'
import { t } from './i18n.js'

// Cliente mínimo de remoteStorage para la app: descubrimiento por WebFinger,
// permiso con authorization code + PKCE (S256), y lectura/escritura de documentos.
// El token se guarda por almacén en localStorage; la contraseña nunca pasa por aquí.

const CLAVE_ALMACENES = 'playgamic:almacenes'
const CLAVE_CUENTAS = 'playgamic:rs:cuentas'
const CLAVE_CUENTA_ACTIVA = 'playgamic:rs:cuenta-activa'
const CLAVE_SERVIDOR = 'playgamic:rs:servidor'
const CLAVE_PENDIENTE = 'playgamic:rs:pendiente'
const CLAVE_USUARIO_SUGERIDO = 'playgamic:rs:usuario-sugerido'

export const SCOPE = 'playgamic:rw'
export const SCOPE_CONFIG_LECTURA = '@playgamic/playgamic-config:r'
export const SCOPE_CONFIG_ESCRITURA = '@playgamic/playgamic-config:rw'
export const SCOPE_CONFIG_ESTANDAR_LECTURA = 'playgamic-config:r'
export const SCOPE_CONFIG_ESTANDAR_ESCRITURA = 'playgamic-config:rw'
export const SCOPE_COMBINADO = `${SCOPE} @playgamic/playgamic:rw ${SCOPE_CONFIG_LECTURA}`
export const SCOPE_COMBINADO_ADMIN = `${SCOPE} @playgamic/playgamic:rw ${SCOPE_CONFIG_ESCRITURA}`
export const SERVIDOR_BASE = 'remotestorage.eines.net'
export const SERVIDOR_POR_DEFECTO = `playgamic@${SERVIDOR_BASE}`
export const NOMBRES = { usuario: 'Tu almacén', servidor: 'Almacén del servidor' }

export const rs = reactive({
  almacenes: { usuario: null, servidor: null },
  cuentas: [], // almacenes de usuario guardados (se puede cambiar entre ellos)
  cuentaActiva: '', // direccion del usuario activo
  pendiente: null,
  retorno: null, // { ambito, ok, mensaje } del último permiso canjeado
  usuarioSugerido: '', // cuenta que aceptó el permiso (rs_user), para proponerla en el paso siguiente
  canjeando: false, // volviendo del permiso y canjeando el código
})

function baseApp() {
  return `${location.origin}${import.meta.env.BASE_URL}`
}

export function cargar() {
  let cuentas = []
  let servidor = null
  let activa = ''

  // Nuevos datos: lista de cuentas de usuario y servidor (indexador) aparte.
  try {
    const c = JSON.parse(localStorage.getItem(CLAVE_CUENTAS) || 'null')
    if (Array.isArray(c)) cuentas = c.filter((a) => a && a.href && a.token && a.direccion)
  } catch (e) { /* datos corruptos */ }
  try {
    const s = JSON.parse(localStorage.getItem(CLAVE_SERVIDOR) || 'null')
    servidor = s && s.token ? s : null
  } catch (e) { /* sin servidor guardado */ }

  // Migración de la versión anterior (un único almacén en playgamic:almacenes).
  if (!cuentas.length || !servidor) {
    try {
      const g = JSON.parse(localStorage.getItem(CLAVE_ALMACENES) || 'null')
      if (g && typeof g === 'object') {
        if (!servidor && g.servidor && g.servidor.token) servidor = g.servidor
        if (!cuentas.length && g.usuario && g.usuario.token) {
          cuentas.push(g.usuario)
        }
      }
    } catch (e) { /* sin datos antiguos */ }
  }

  try {
    const act = localStorage.getItem(CLAVE_CUENTA_ACTIVA) || ''
    activa = cuentas.some((a) => a.direccion === act) ? act : (cuentas[0]?.direccion || '')
  } catch (e) { activa = cuentas[0]?.direccion || '' }

  rs.cuentas = cuentas
  rs.cuentaActiva = activa
  rs.almacenes.usuario = cuentas.find((a) => a.direccion === activa) || null
  rs.almacenes.servidor = servidor

  try {
    const p = JSON.parse(localStorage.getItem(CLAVE_PENDIENTE) || 'null')
    rs.pendiente = p && p.state ? p : null
  } catch (e) { rs.pendiente = null }
  try {
    const u = localStorage.getItem(CLAVE_USUARIO_SUGERIDO) || ''
    if (/^[a-z0-9._+-]+(@[a-z0-9.-]+)?$/.test(u)) rs.usuarioSugerido = u
  } catch (e) { /* sin almacenamiento */ }
}

export function guardar() {
  try {
    localStorage.setItem(CLAVE_CUENTAS, JSON.stringify(rs.cuentas))
    localStorage.setItem(CLAVE_CUENTA_ACTIVA, rs.cuentaActiva)
    localStorage.setItem(CLAVE_SERVIDOR, JSON.stringify(rs.almacenes.servidor))
    // Copia de compatibilidad: quien aún mire la clave antigua ve el estado activo.
    localStorage.setItem(CLAVE_ALMACENES, JSON.stringify(rs.almacenes))
  } catch (e) { /* sin almacenamiento */ }
}

export function configurado() {
  return Boolean(rs.almacenes.usuario?.token && rs.almacenes.servidor?.token)
}

export function activarCuenta(direccion) {
  const d = String(direccion || '').toLowerCase()
  const cuenta = rs.cuentas.find((a) => a.direccion === d)
  if (!cuenta) return false
  rs.cuentaActiva = d
  rs.almacenes.usuario = cuenta
  guardar()
  return true
}

export function desconectarCuenta(direccion) {
  const d = String(direccion || '').toLowerCase()
  rs.cuentas = rs.cuentas.filter((a) => a.direccion !== d)
  if (rs.cuentaActiva === d) rs.cuentaActiva = rs.cuentas[0]?.direccion || ''
  rs.almacenes.usuario = rs.cuentas.find((a) => a.direccion === rs.cuentaActiva) || null
  guardar()
}

// Guarda una cuenta de usuario recién autorizada (o reautorizada) y la deja activa.
// El servidor (indexador) es único y compartido entre cuentas; si se pasa, se guarda.
function guardarCuenta(usuario, servidor) {
  if (!usuario || !usuario.direccion || !usuario.token) return
  const d = String(usuario.direccion).toLowerCase()
  usuario.direccion = d
  rs.cuentas = [...rs.cuentas.filter((a) => a.direccion !== d), usuario]
  rs.cuentaActiva = d
  rs.almacenes.usuario = usuario
  if (servidor && servidor.token) rs.almacenes.servidor = servidor
  guardar()
}

export function desconectar(ambito) {
  if (rs.pendiente && rs.pendiente.ambito === ambito) {
    rs.pendiente = null
    try { localStorage.removeItem(CLAVE_PENDIENTE) } catch (e) { /* nada */ }
  }
  if (ambito === 'usuario') {
    const actual = rs.almacenes.usuario?.direccion
    if (actual) desconectarCuenta(actual)
    else { rs.almacenes.usuario = null; guardar() }
    return
  }
  if (ambito === 'servidor') {
    rs.almacenes.servidor = null
    guardar()
    return
  }
  rs.almacenes[ambito] = null
  guardar()
}

// ---------------------------------------------------------------- utilidades

function b64url(bytes) {
  let s = ''
  for (const b of new Uint8Array(bytes)) s += String.fromCharCode(b)
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

function azar(n) {
  const b = new Uint8Array(n)
  crypto.getRandomValues(b)
  return b64url(b)
}

async function retoPkce(verifier) {
  const datos = new TextEncoder().encode(verifier)
  const huella = await crypto.subtle.digest('SHA-256', datos)
  return b64url(huella)
}

// ---------------------------------------------------------------- descubrir

export async function descubrir(direccion) {
  const d = String(direccion || '').trim().toLowerCase()
  const m = /^([a-z0-9._+-]+)@([a-z0-9.-]+)$/.exec(d)
  if (!m) throw new Error(t('rsDireccionFormato'))
  const [, usuario, host] = m
  if (host.includes('..') || host.startsWith('.') || host.endsWith('.')) {
    throw new Error(t('Ese servidor no parece una dirección válida'))
  }
  let r
  try {
    r = await fetchConTiempo(
      `https://${host}/.well-known/webfinger?resource=${encodeURIComponent(`acct:${usuario}@${host}`)}`,
      { headers: { Accept: 'application/jrd+json' } },
      12000,
    )
  } catch (e) {
    throw new Error(t('rsSinContacto', { host }))
  }
  if (r.status === 404) {
    const err = new Error(t('rsDireccionNoExiste', { d }))
    err.codigo = 'no-existe'
    throw err
  }
  if (!r.ok) throw new Error(t('rsHostRespondio', { host, estado: r.status }))
  let j
  try { j = await r.json() } catch (e) { throw new Error(t('rsDescubrimientoInvalido', { host })) }
  const enlace = (j.links || []).find((l) => {
    const rel = String(l && l.rel ? l.rel : '').toLowerCase()
    return rel === 'remotestorage' || rel.endsWith('draft-dejong-remotestorage')
  })
  if (!enlace || !enlace.href) throw new Error(t('rsNoEsRemoteStorage', { d }))
  const props = enlace.properties || {}
  const auth = props['auth-endpoint'] || props['http://tools.ietf.org/html/rfc6749#section-4.2']
  if (!auth) throw new Error(t('El servidor no anuncia dónde se pide el permiso'))
  return {
    direccion: d,
    usuario,
    host,
    href: String(enlace.href).replace(/\/+$/, ''),
    auth: String(auth).replace(/\/+$/, ''),
  }
}

// ---------------------------------------------------------------- permiso

export async function prepararPermiso(direccion, ambito, opciones = {}) {
  const completo = ambito === 'completo'
  const soloServidor = completo && String(direccion || '').trim().toLowerCase()
    .replace(/^https?:\/\//, '').replace(/\/+$/, '') === SERVIDOR_BASE
  let s
  let tokenEndpoint
  if (soloServidor) {
    s = {
      direccion: SERVIDOR_BASE,
      host: SERVIDOR_BASE,
      href: `https://${SERVIDOR_BASE}/storage`,
      auth: `https://${SERVIDOR_BASE}/oauth`,
    }
    tokenEndpoint = `https://${SERVIDOR_BASE}/oauth/token`
  } else {
    s = await descubrir(direccion)
    tokenEndpoint = s.auth.replace(/\/oauth\/[^/]+$/, '/oauth/token')
  }
  let scope = SCOPE
  if (completo) {
    scope = opciones.adminConfig ? SCOPE_COMBINADO_ADMIN : SCOPE_COMBINADO
  } else if (ambito === 'servidor') {
    // remoteStorage estándar: la cuenta del servidor es la dueña de sus
    // carpetas playgamic/ y playgamic-config/.
    scope = opciones.adminConfig
      ? `${SCOPE} ${SCOPE_CONFIG_ESTANDAR_ESCRITURA}`
      : `${SCOPE} ${SCOPE_CONFIG_ESTANDAR_LECTURA}`
  }
  let servidor = null
  if (completo) {
    const srv = soloServidor
      ? {
          direccion: SERVIDOR_POR_DEFECTO,
          href: `https://${SERVIDOR_BASE}/storage/playgamic`,
          auth: `https://${SERVIDOR_BASE}/oauth/playgamic`,
          tokenEndpoint: `https://${SERVIDOR_BASE}/oauth/token`,
        }
      : (s.direccion === SERVIDOR_POR_DEFECTO.toLowerCase() ? s : await descubrir(SERVIDOR_POR_DEFECTO))
    servidor = {
      direccion: srv.direccion,
      href: srv.href,
      auth: srv.auth,
      tokenEndpoint: srv.tokenEndpoint || srv.auth.replace(/\/oauth\/[^/]+$/, '/oauth/token'),
    }
  }
  const verifier = azar(32)
  const challenge = await retoPkce(verifier)
  const state = azar(16)
  const redirectUri = baseApp()
  const u = new URL(s.auth)
  u.searchParams.set('response_type', 'code')
  u.searchParams.set('client_id', redirectUri)
  u.searchParams.set('redirect_uri', redirectUri)
  u.searchParams.set('scope', scope)
  u.searchParams.set('state', state)
  u.searchParams.set('code_challenge', challenge)
  u.searchParams.set('code_challenge_method', 'S256')

  const pendiente = {
    ambito,
    direccion: s.direccion,
    hostUsuario: s.host,
    href: s.href,
    auth: s.auth,
    tokenEndpoint,
    verifier,
    state,
    scope,
    redirectUri,
    clientId: redirectUri,
    authorize: u.toString(),
    creado: Date.now(),
    ...(opciones.autoAdmin ? { adminSolicitado: true } : {}),
    ...(servidor ? { servidor } : {}),
  }
  rs.pendiente = pendiente
  try { localStorage.setItem(CLAVE_PENDIENTE, JSON.stringify(pendiente)) } catch (e) { /* sin almacenamiento */ }
  return pendiente
}

async function intentarAscensoConfigAdmin(pend, almacen, usuarioFinal = '') {
  if (!pend || pend.adminSolicitado || pend.ambito !== 'servidor') return false
  try {
    const direccionAlmacen = String(almacen?.direccion || pend.direccion || '').toLowerCase()
    const host = direccionAlmacen.split('@')[1] || ''
    const candidatos = new Set([direccionAlmacen])
    if (usuarioFinal) candidatos.add(String(usuarioFinal).toLowerCase())
    if (host && usuarioFinal && !String(usuarioFinal).includes('@')) candidatos.add(`${String(usuarioFinal).toLowerCase()}@${host}`)
    const activa = String(rs.almacenes.usuario?.direccion || '').toLowerCase()
    if (activa) candidatos.add(activa)
    const admins = await leerAdminsConfigServidor(almacen)
    if (![...candidatos].some((d) => d && admins.includes(d))) return false
    const nueva = await prepararPermiso(almacen.direccion || pend.direccion, 'servidor', { adminConfig: true, autoAdmin: true })
    if (nueva?.authorize) {
      window.location.assign(nueva.authorize)
      return true
    }
  } catch (e) { /* sin lista o sin permiso */ }
  return false
}

async function leerAdminsConfigServidor(almacen) {
  try {
    const r = await fetchConTiempo(`${almacen.href}/playgamic-config/admins.json`, {
      headers: { Authorization: `Bearer ${almacen.token}` },
    }, 10000)
    if (!r.ok) return []
    const doc = await r.json().catch(() => null)
    const lista = Array.isArray(doc) ? doc : (Array.isArray(doc?.admins) ? doc.admins : [])
    return lista.map((x) => String(x || '').trim().toLowerCase()).filter(Boolean)
  } catch (e) {
    return []
  }
}

// Al volver del servidor con ?code=&state=: canjea el código por un token y
// guarda el almacén. Se llama una vez al arrancar, antes de montar Vue.
export async function procesarRetorno() {
  const u = new URL(location.href)
  const code = u.searchParams.get('code')
  const state = u.searchParams.get('state')
  const error = u.searchParams.get('error')
  // Cuenta que ha aceptado el permiso (la manda el servidor al volver).
  const rsUser = String(u.searchParams.get('rs_user') || '').trim().toLowerCase()
  // Proveedores antiguos (implicit grant, p. ej. 5apps) devuelven el token en el
  // fragmento: #access_token=...&state=... (sin code ni canje PKCE).
  const frag = new URLSearchParams(u.hash.replace(/^#/, ''))
  const tokenImplicito = frag.get('access_token')
  const estadoImplicito = frag.get('state')
  const errorImplicito = frag.get('error')
  if (!code && !error && !tokenImplicito) return

  u.searchParams.delete('code')
  u.searchParams.delete('state')
  u.searchParams.delete('error')
  u.searchParams.delete('rs_user')
  frag.delete('access_token')
  frag.delete('token_type')
  frag.delete('expires_in')
  frag.delete('scope')
  frag.delete('state')
  frag.delete('error')
  const hashLimpio = frag.toString() ? `#${frag.toString()}` : ''
  history.replaceState(null, '', u.pathname + u.search + hashLimpio)

  const pend = rs.pendiente
  if (error || errorImplicito) {
    rs.retorno = { ambito: pend?.ambito || null, ok: false, mensaje: t('rsPermisoRechazado', { error: error || errorImplicito }) }
    return
  }
  const estadoVuelto = tokenImplicito ? estadoImplicito : state
  if (!pend || pend.state !== estadoVuelto) {
    rs.retorno = {
      ambito: null, ok: false,
      mensaje: t('El permiso se pidió en otro navegador o ha caducado. Vuelve a pulsar Conectar aquí.'),
    }
    return
  }

  rs.canjeando = true
  try {
    if (tokenImplicito) {
      const almacen = {
        direccion: pend.direccion,
        href: pend.href,
        auth: pend.auth,
        tokenEndpoint: pend.tokenEndpoint,
        token: tokenImplicito,
        scope: pend.scope,
        conectado: new Date().toISOString(),
      }
      if (pend.ambito === 'usuario') {
        guardarCuenta(almacen)
      } else {
        rs.almacenes.servidor = almacen
        guardar()
      }
      const prueba = await probarAlmacen(pend.ambito)
      if (!prueba.ok) {
        if (pend.ambito === 'usuario') desconectarCuenta(almacen.direccion)
        else { rs.almacenes.servidor = null; guardar() }
        throw new Error(t('rsPermisoAlmacenNoResponde', { motivo: prueba.motivo }))
      }
      if (await intentarAscensoConfigAdmin(pend, almacen, rsUser)) return
      rs.pendiente = null
      try { localStorage.removeItem(CLAVE_PENDIENTE) } catch (e) { /* nada */ }
      rs.retorno = { ambito: pend.ambito, ok: true, mensaje: t('rsPermisoConcedido', { direccion: pend.direccion }) }
      return
    }

    const cuerpo = new URLSearchParams({
      grant_type: 'authorization_code',
      code,
      code_verifier: pend.verifier,
      client_id: pend.clientId,
      redirect_uri: pend.redirectUri,
    })
    const r = await fetchConTiempo(pend.tokenEndpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: cuerpo,
    }, 15000)
    const j = await r.json().catch(() => ({}))
    if (!r.ok || !j.access_token) {
      throw new Error(j.error_description || j.error || t('rsServidorRespondio', { estado: r.status }))
    }
    if (pend.ambito === 'completo' && pend.servidor) {
      const host = pend.hostUsuario || String(pend.direccion || '').split('@')[1] || ''
      if (!/^[a-z0-9._+-]+$/.test(rsUser) || rsUser === 'playgamic' || !host) {
        throw new Error(t('No se ha podido saber qué cuenta ha autorizado el permiso.'))
      }
      const usuarioFinal = `${rsUser}@${host}`
      let sUser = null
      if (pend.direccion === SERVIDOR_BASE) {
        sUser = {
          direccion: usuarioFinal,
          href: `https://${host}/storage/${encodeURIComponent(rsUser)}`,
          auth: `https://${host}/oauth/${encodeURIComponent(rsUser)}`,
        }
      } else {
        try { sUser = await descubrir(usuarioFinal) } catch (e) { sUser = null }
      }
      if (!sUser) throw new Error(t('No se ha podido preparar el permiso.'))
      const ahora = new Date().toISOString()
      const usuario = {
        direccion: usuarioFinal,
        href: sUser?.href || pend.href,
        auth: sUser?.auth || pend.auth,
        tokenEndpoint: pend.tokenEndpoint,
        token: j.access_token,
        scope: j.scope || pend.scope,
        conectado: ahora,
      }
      const servidor = {
        direccion: pend.servidor.direccion,
        href: pend.servidor.href,
        auth: pend.servidor.auth,
        tokenEndpoint: pend.servidor.tokenEndpoint || pend.tokenEndpoint,
        token: j.access_token,
        scope: j.scope || pend.scope,
        conectado: ahora,
      }
      guardarCuenta(usuario, servidor)
      const [pruebaUsuario, pruebaServidor] = await Promise.all([probarAlmacen('usuario'), probarAlmacen('servidor')])
      if (!pruebaUsuario.ok || !pruebaServidor.ok) {
        desconectarCuenta(usuarioFinal)
        if (!rs.cuentas.length) rs.almacenes.servidor = null
        guardar()
        throw new Error(t('rsPermisoAlmacenNoResponde', { motivo: !pruebaUsuario.ok ? pruebaUsuario.motivo : pruebaServidor.motivo }))
      }
      if (!pend.adminSolicitado && String(pend.direccion || '').toLowerCase() === SERVIDOR_BASE) {
        try {
          const admins = await leerAdminsConfigServidor(servidor)
          if (admins.includes(usuarioFinal)) {
            const nueva = await prepararPermiso(SERVIDOR_BASE, 'completo', { adminConfig: true, autoAdmin: true })
            if (nueva?.authorize) {
              window.location.assign(nueva.authorize)
              return
            }
          }
        } catch (e) { /* sin lista de administradores */ }
      }
      rs.pendiente = null
      try { localStorage.removeItem(CLAVE_PENDIENTE) } catch (e) { /* nada */ }
      if (/^[a-z0-9._+-]+$/.test(rsUser)) {
        rs.usuarioSugerido = rsUser
        try { localStorage.setItem(CLAVE_USUARIO_SUGERIDO, rsUser) } catch (e) { /* nada */ }
      }
      rs.retorno = {
        ambito: 'completo', ok: true,
        mensaje: t('rsPermisoConcedido', { direccion: usuarioFinal }),
      }
      return
    }

    const almacen = {
      direccion: pend.direccion,
      href: pend.href,
      auth: pend.auth,
      tokenEndpoint: pend.tokenEndpoint,
      token: j.access_token,
      scope: j.scope || pend.scope,
      conectado: new Date().toISOString(),
    }
    if (pend.ambito === 'usuario') {
      guardarCuenta(almacen)
    } else {
      rs.almacenes.servidor = almacen
      guardar()
    }

    // Un permiso guardado no prueba que el almacén responda: se prueba de verdad.
    const prueba = await probarAlmacen(pend.ambito)
    if (!prueba.ok) {
      if (pend.ambito === 'usuario') {
        desconectarCuenta(almacen.direccion)
      } else {
        rs.almacenes.servidor = null
        guardar()
      }
      throw new Error(t('rsPermisoAlmacenNoResponde', { motivo: prueba.motivo }))
    }
    if (await intentarAscensoConfigAdmin(pend, almacen, rsUser)) return

    rs.pendiente = null
    try { localStorage.removeItem(CLAVE_PENDIENTE) } catch (e) { /* nada */ }
    // Al conectar el almacén del servidor, el servidor nos dice con qué cuenta se ha aceptado:
    // se propone como usuario para el paso siguiente (tu almacén).
    if (pend.ambito === 'servidor' && /^[a-z0-9._+-]+(@[a-z0-9.-]+)?$/.test(rsUser)) {
      rs.usuarioSugerido = rsUser
      try { localStorage.setItem(CLAVE_USUARIO_SUGERIDO, rsUser) } catch (e) { /* nada */ }
    }
    rs.retorno = {
      ambito: pend.ambito, ok: true,
      mensaje: t('rsPermisoConcedido', { direccion: pend.direccion }),
    }
  } catch (e) {
    rs.retorno = {
      ambito: pend.ambito, ok: false,
      mensaje: t('rsNoCanjearPermiso', { motivo: e.name === 'AbortError' ? t('sin conexión') : (e.message || t('error desconocido')) }),
    }
  } finally {
    rs.canjeando = false
  }
}

async function fetchConTiempo(url, opciones = {}, ms = 20000) {
  const ctl = new AbortController()
  const alarma = setTimeout(() => ctl.abort(), ms)
  try {
    return await fetch(url, { ...opciones, signal: ctl.signal })
  } finally {
    clearTimeout(alarma)
  }
}

// ---------------------------------------------------------------- leer y escribir

async function pedir(ambito, metodo, ruta, { cuerpo, tipo, ifMatch, ifNoneMatch, aceptar } = {}) {
  const a = rs.almacenes[ambito]
  if (!a?.token) throw new Error(t('rsAlmacenNoConectado', { almacen: t(NOMBRES[ambito]) }))
  const limpia = String(ruta).replace(/^\/+/, '').replace(/\/{2,}/g, '/')
  const cabeceras = { Authorization: `Bearer ${a.token}` }
  if (tipo) cabeceras['Content-Type'] = tipo
  if (aceptar) cabeceras.Accept = aceptar
  if (ifMatch) cabeceras['If-Match'] = ifMatch
  if (ifNoneMatch) cabeceras['If-None-Match'] = ifNoneMatch
  return fetchConTiempo(`${a.href}/${limpia}`, { method: metodo, headers: cabeceras, body: cuerpo })
}

// GET a la carpeta que la app tiene concedida: comprueba credencial y servidor.
// 404 en la carpeta es un almacén vacío, no un fallo de permiso. La raíz del
// almacén no vale: este servidor niega cualquier ruta fuera de un scope.
export async function probarAlmacen(ambito) {
  try {
    const r = await pedir(ambito, 'GET', `${SCOPE.split(':')[0]}/`, { aceptar: 'application/ld+json' })
    if (r.ok) return { ok: true, estado: r.status }
    if (r.status === 404) return { ok: true, estado: r.status, vacio: true }
    let detalle = ''
    try { detalle = (await r.json()).error || '' } catch (e) { /* sin cuerpo */ }
    return { ok: false, estado: r.status, motivo: detalle ? t('rsHttpDetalle', { estado: r.status, detalle }) : t('rsHttpEstado', { estado: r.status }) }
  } catch (e) {
    return { ok: false, motivo: t('sin conexión') }
  }
}

// Listado de carpeta: devuelve { items: { nombre: { ETag, 'Content-Type', 'Content-Length' } } }.
// 404 significa carpeta vacía o que aún no existe: { items: {} }.
export async function listar(ambito, carpeta) {
  const ruta = String(carpeta || '').replace(/^\/+/, '').replace(/\/?$/, '/')
  const r = await pedir(ambito, 'GET', ruta, { aceptar: 'application/ld+json' })
  if (r.status === 404) return {}
  if (!r.ok) throw new Error(t('rsNoSePuedeListar', { ruta: ruta || t('el almacén'), estado: r.status }))
  const cuerpo = await r.json()
  return cuerpo.items || cuerpo || {}
}

// Listado mixto de una carpeta: archivos y subcarpetas (para borrados recursivos).
export async function listarEntradas(ambito, carpeta) {
  const ruta = String(carpeta || '').replace(/^\/+/, '').replace(/\/?$/, '/')
  if (!ruta || ruta === '/') return { archivos: [], carpetas: [] }
  const r = await pedir(ambito, 'GET', ruta, { aceptar: 'application/ld+json' })
  if (r.status === 404) return { archivos: [], carpetas: [] }
  if (!r.ok) throw new Error(t('rsNoSePuedeListar', { ruta, estado: r.status }))
  let cuerpo = {}
  try { cuerpo = await r.json() } catch (e) { return { archivos: [], carpetas: [] } }
  const archivos = new Set()
  const carpetas = new Set()
  const items = cuerpo && typeof cuerpo === 'object' && cuerpo.items && typeof cuerpo.items === 'object'
    ? cuerpo.items
    : (cuerpo && typeof cuerpo === 'object' && !('@context' in cuerpo) ? cuerpo : {})
  for (const [nombreOriginal, meta] of Object.entries(items)) {
    if (!nombreOriginal || nombreOriginal === 'folders' || nombreOriginal === 'items') continue
    const nombre = String(nombreOriginal).replace(/^\/+/, '').replace(/\/+$/, '')
    if (!nombre) continue
    const tipo = meta && typeof meta === 'object' ? String(meta['Content-Type'] || meta['content-type'] || '') : ''
    const esCarpeta = String(nombreOriginal).endsWith('/')
      || Boolean(meta && typeof meta === 'object' && (meta.items || meta.folders || tipo === 'application/ld+json'))
    if (esCarpeta) carpetas.add(nombre)
    else archivos.add(nombre)
  }
  const folders = cuerpo && typeof cuerpo === 'object' ? cuerpo.folders : null
  if (Array.isArray(folders)) {
    for (const f of folders) {
      const nombre = String(f || '').replace(/^\/+/, '').replace(/\/+$/, '')
      if (nombre) carpetas.add(nombre)
    }
  } else if (folders && typeof folders === 'object') {
    for (const f of Object.keys(folders)) {
      const nombre = String(f || '').replace(/^\/+/, '').replace(/\/+$/, '')
      if (nombre) carpetas.add(nombre)
    }
  }
  return { archivos: [...archivos], carpetas: [...carpetas] }
}

// Lee un JSON. Devuelve { documento: null } si no existe.
export async function leerJson(ambito, ruta) {
  const r = await pedir(ambito, 'GET', ruta)
  if (r.status === 404) return { documento: null, etag: null }
  if (!r.ok) throw new Error(t('rsNoSePuedeLeer', { ruta, estado: r.status }))
  const etag = r.headers.get('ETag')
  let documento = null
  try { documento = await r.json() } catch (e) { throw new Error(t('rsJsonInvalido', { ruta })) }
  return { documento, etag }
}

// ---- Índice de carpetas públicas ----
// Algunos servidores (p. ej. 5apps) no dejan listar carpetas públicas sin token
// aunque sí sirven sus archivos. Para no depender del listado, cada carpeta
// pública de un almacén de usuario guarda un _indice.json con sus archivos y
// subcarpetas, que se actualiza al escribir o borrar.
function partesPublicas(ruta) {
  const limpia = String(ruta || '').replace(/^\/+/, '')
  if (!limpia.startsWith('public/playgamic/')) return null
  const partes = limpia.slice('public/playgamic/'.length).split('/').filter(Boolean)
  return partes.length ? partes : null
}

async function escribirIndiceDirecto(ambito, rutaIndice, doc) {
  const r = await pedir(ambito, 'PUT', rutaIndice, {
    cuerpo: JSON.stringify(doc, null, 2),
    tipo: 'application/json',
  })
  if (!r.ok && r.status !== 304) throw new Error('no se pudo guardar el índice')
}

async function cambiarIndice(ambito, dirRuta, fn) {
  const rutaIndice = `${dirRuta}/_indice.json`
  let doc = { v: 1, items: {}, folders: {} }
  try {
    const r = await pedir(ambito, 'GET', rutaIndice)
    if (r.ok) {
      const j = await r.json().catch(() => null)
      if (j && typeof j === 'object') {
        doc = {
          v: 1,
          items: j.items && typeof j.items === 'object' ? { ...j.items } : {},
          folders: j.folders && typeof j.folders === 'object' ? { ...j.folders } : {},
        }
      }
    }
  } catch (e) { /* sin índice previo */ }
  fn(doc)
  doc.actualizado = new Date().toISOString()
  await escribirIndiceDirecto(ambito, rutaIndice, doc)
}

async function actualizarIndicePublico(ambito, ruta, { agregar = true } = {}) {
  if (ambito !== 'usuario') return
  const partes = partesPublicas(ruta)
  if (!partes) return
  const nombre = partes[partes.length - 1]
  if (nombre === '_indice.json') return
  const dirs = partes.slice(0, -1)
  const dirRuta = 'public/playgamic' + (dirs.length ? '/' + dirs.join('/') : '')
  if (agregar) {
    await cambiarIndice(ambito, dirRuta, (doc) => { doc.items[nombre] = '' })
    for (let i = dirs.length - 1; i >= 0; i--) {
      const carpeta = dirs[i]
      const rutaAncestro = 'public/playgamic' + (i ? '/' + dirs.slice(0, i).join('/') : '')
      await cambiarIndice(ambito, rutaAncestro, (doc) => { doc.folders[carpeta] = '' })
    }
  } else {
    await cambiarIndice(ambito, dirRuta, (doc) => { delete doc.items[nombre] })
  }
}

export async function escribirJson(ambito, ruta, documento, { ifMatch, ifNoneMatch } = {}) {
  const r = await pedir(ambito, 'PUT', ruta, {
    cuerpo: JSON.stringify(documento, null, 2),
    tipo: 'application/json',
    ifMatch,
    ifNoneMatch,
  })
  if (r.status === 412) throw new Error(t('el documento ha cambiado mientras tanto (412)'))
  // Algunos servidores remoteStorage responden 304 si el PUT no cambia el contenido:
  // para nosotros es un guardado correcto (ya está eso mismo).
  if (r.status === 304) {
    try { await actualizarIndicePublico(ambito, ruta, { agregar: true }) } catch (e) { /* sin índice */ }
    return { etag: r.headers.get('ETag') }
  }
  if (!r.ok) {
    let detalle = ''
    try {
      const j = await r.json()
      detalle = j.detalle || j.error || ''
    } catch (e) { /* sin cuerpo */ }
    throw new Error(t('rsNoSePuedeGuardar', { ruta, estado: r.status, detalle: detalle ? ': ' + detalle : '' }))
  }
  try { await actualizarIndicePublico(ambito, ruta, { agregar: true }) } catch (e) { /* sin índice */ }
  return { etag: r.headers.get('ETag') }
}

export async function borrar(ambito, ruta) {
  const r = await pedir(ambito, 'DELETE', ruta)
  if (r.status === 404) return { borrado: false }
  if (!r.ok) throw new Error(t('rsNoSePuedeBorrar', { ruta, estado: r.status }))
  try { await actualizarIndicePublico(ambito, ruta, { agregar: false }) } catch (e) { /* sin índice */ }
  return { borrado: true }
}

// Texto tal cual (para credenciales guardadas como texto plano o JSON).
export async function leerTexto(ambito, ruta) {
  const r = await pedir(ambito, 'GET', ruta)
  if (r.status === 404) return null
  if (!r.ok) throw new Error(t('rsNoSePuedeLeer', { ruta, estado: r.status }))
  return r.text()
}

// Ficheros binarios (avatar, imágenes). Devuelven un Blob o null si no existen.
export async function leerBinario(ambito, ruta) {
  const r = await pedir(ambito, 'GET', ruta)
  if (r.status === 404) return null
  if (!r.ok) throw new Error(t('rsNoSePuedeLeer', { ruta, estado: r.status }))
  return r.blob()
}

export async function escribirBinario(ambito, ruta, blob) {
  const r = await pedir(ambito, 'PUT', ruta, { cuerpo: blob, tipo: blob.type || 'application/octet-stream' })
  if (r.status === 304) {
    try { await actualizarIndicePublico(ambito, ruta, { agregar: true }) } catch (e) { /* sin índice */ }
    return { etag: r.headers.get('ETag') }
  }
  if (!r.ok) {
    let detalle = ''
    try {
      const j = await r.json()
      detalle = j.detalle || j.error || ''
    } catch (e) { /* sin cuerpo */ }
    throw new Error(t('rsNoSePuedeGuardar', { ruta, estado: r.status, detalle: detalle ? ': ' + detalle : '' }))
  }
  try { await actualizarIndicePublico(ambito, ruta, { agregar: true }) } catch (e) { /* sin índice */ }
  return { etag: r.headers.get('ETag') }
}
