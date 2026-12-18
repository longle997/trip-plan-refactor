import { useEffect, useState } from 'react'
import { fetchTripImage } from './service.js'

// Demo/data URLs and bundled images remain normal images. Backend asset paths
// are fetched with the user's current access and released on unmount/change.
export default function SecureImage({ src, ...props }) {
  const privateAsset = typeof src === 'string' && /^\/trips\/[a-f\d-]{36}\/assets\/[a-f\d-]{36}$/i.test(src)
  const [loaded, setLoaded] = useState(null)
  useEffect(() => {
    if (!privateAsset) return undefined
    const controller = new AbortController()
    let objectUrl
    setLoaded(null)
    fetchTripImage(src, controller.signal).then(blob => {
      if (!controller.signal.aborted) {
        objectUrl = URL.createObjectURL(blob)
        setLoaded({ src, url: objectUrl })
      }
    }).catch(() => {})
    return () => { controller.abort(); if (objectUrl) URL.revokeObjectURL(objectUrl) }
  }, [src, privateAsset])
  return <img {...props} src={privateAsset ? (loaded?.src === src ? loaded.url : undefined) : src} />
}
