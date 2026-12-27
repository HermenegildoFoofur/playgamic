import { leerBinario } from './rs.js'

// Miniatura del avatar del almacén del usuario como data URL (JPEG 96×96).
// Se incrusta en la partida para que quien la vea vea la cara sin necesidad
// de permiso sobre el almacén de esa persona.
export async function miniaturaAvatar(lado = 96) {
  try {
    let blob = await leerBinario('usuario', 'public/playgamic/avatar.jpg')
    if (!blob) blob = await leerBinario('usuario', 'playgamic/avatar.jpg')
    if (!blob) return ''
    const url = URL.createObjectURL(blob)
    try {
      const img = await new Promise((ok, fallo) => {
        const i = new Image()
        i.onload = () => ok(i)
        i.onerror = () => fallo(new Error('imagen ilegible'))
        i.src = url
      })
      const lienzo = document.createElement('canvas')
      lienzo.width = lado
      lienzo.height = lado
      lienzo.getContext('2d').drawImage(img, 0, 0, lado, lado)
      return lienzo.toDataURL('image/jpeg', 0.72)
    } finally {
      URL.revokeObjectURL(url)
    }
  } catch (e) {
    return ''
  }
}
