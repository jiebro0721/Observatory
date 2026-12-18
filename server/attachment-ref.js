// Only these local formats may be turned into an image data URL. A remote
// URL, including a URL containing a digest, is never a local attachment.
export function imageRef(value) {
  const match = typeof value === 'string' && /^ob-image:(png|jpeg|webp|gif|avif):([a-f0-9]{64})$/.exec(value)
  return match ? { mime: `image/${match[1]}`, blob: match[2] } : null
}
