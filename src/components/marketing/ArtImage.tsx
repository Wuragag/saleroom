import { getImageProps } from "next/image"
import type { ShotImage } from "@/data/marketing/shots"

/**
 * A screenshot with art direction: the desktop capture, and under 720px the
 * phone-width capture of the same screen when there is one. Both go through
 * the Next image optimizer (getImageProps), so widths and formats match
 * next/image.
 */
export default function ArtImage({
  image,
  alt,
  sizes,
  priority = false,
}: {
  image: ShotImage
  alt: string
  sizes: string
  priority?: boolean
}) {
  const { props } = getImageProps({ src: image.src, width: image.width, height: image.height, alt, sizes, priority })
  if (!image.mobile) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img {...props} alt={alt} />
  }
  const { props: phone } = getImageProps({ ...image.mobile, alt, sizes: "100vw" })
  return (
    <picture>
      <source media="(max-width: 720px)" srcSet={phone.srcSet} sizes="100vw" width={phone.width} height={phone.height} />
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img {...props} alt={alt} />
    </picture>
  )
}
