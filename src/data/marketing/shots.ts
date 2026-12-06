/**
 * The product screenshots used across the marketing site. All are the real
 * product with a demo workspace (Halyard selling to Northwind Logistics).
 *
 * `mobile` is a second capture of the same screen at phone width, served
 * under 720px so the interface stays readable. `carbon` marks the seller's
 * side of the product: those print as carbon blue on a canary sheet.
 */
export interface ShotSource {
  src: string
  width: number
  height: number
}

export interface ShotImage extends ShotSource {
  mobile?: ShotSource
  /** Seller-side screen: shown as the canary carbon copy. */
  carbon?: boolean
}

export const SHOTS = {
  buyer: {
    src: "/marketing/buyer-room.webp", width: 2400, height: 1500,
    mobile: { src: "/marketing/buyer-room-m.webp", width: 780, height: 1688 },
  },
  buyerPhone: { src: "/marketing/buyer-room-m.webp", width: 780, height: 1688 },
  visitors: {
    src: "/marketing/seller-visitors.webp", width: 2352, height: 1900, carbon: true,
    mobile: { src: "/marketing/seller-visitors-m.webp", width: 700, height: 1284 },
  },
  timeline: {
    src: "/marketing/seller-timeline.webp", width: 2352, height: 1810, carbon: true,
    mobile: { src: "/marketing/seller-timeline-m.webp", width: 700, height: 1586 },
  },
  deal: {
    src: "/marketing/deal-committee.webp", width: 2400, height: 1154, carbon: true,
    mobile: { src: "/marketing/deal-committee-m.webp", width: 1010, height: 652 },
  },
  pipeline: {
    src: "/marketing/pipeline.webp", width: 2400, height: 1267, carbon: true,
    mobile: { src: "/marketing/pipeline-m.webp", width: 700, height: 990 },
  },
  editor: {
    src: "/marketing/editor-room.webp", width: 2400, height: 1500, carbon: true,
    mobile: { src: "/marketing/editor-room-m.webp", width: 780, height: 1500 },
  },
} satisfies Record<string, ShotImage>
