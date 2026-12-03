/**
 * Identify an uploaded image from its bytes, not the client-declared MIME
 * type. Every upload route stores into a public Blob with `contentType` set
 * from the request; trusting `file.type` let any file (HTML, SVG with
 * script, a polyglot) be stored and served from our Blob store under an
 * image type of the uploader's choosing.
 */

export type SniffedImageType = "image/jpeg" | "image/png" | "image/webp";

export function sniffImageType(bytes: Uint8Array): SniffedImageType | null {
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return "image/jpeg";
  }
  const png = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  if (bytes.length >= png.length && png.every((b, i) => bytes[i] === b)) {
    return "image/png";
  }
  const ascii = (from: number, to: number) => String.fromCharCode(...bytes.subarray(from, to));
  if (bytes.length >= 12 && ascii(0, 4) === "RIFF" && ascii(8, 12) === "WEBP") {
    return "image/webp";
  }
  return null;
}

export const IMAGE_EXTENSION: Record<SniffedImageType, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};
