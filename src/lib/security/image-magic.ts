import { ValidationError } from "@/lib/errors";

type DetectedImage = {
  mimeType: "image/jpeg" | "image/png" | "image/gif" | "image/webp";
};

function startsWith(bytes: Buffer, signature: number[]) {
  if (bytes.length < signature.length) return false;
  return signature.every((value, index) => bytes[index] === value);
}

/**
 * Detect image type from file magic bytes (ignores client-provided Content-Type).
 */
export function detectImageMimeFromMagic(body: Buffer): DetectedImage {
  if (startsWith(body, [0xff, 0xd8, 0xff])) {
    return { mimeType: "image/jpeg" };
  }
  if (startsWith(body, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) {
    return { mimeType: "image/png" };
  }
  if (startsWith(body, [0x47, 0x49, 0x46, 0x38])) {
    return { mimeType: "image/gif" };
  }
  // RIFF....WEBP
  if (
    body.length >= 12 &&
    body[0] === 0x52 &&
    body[1] === 0x49 &&
    body[2] === 0x46 &&
    body[3] === 0x46 &&
    body[8] === 0x57 &&
    body[9] === 0x45 &&
    body[10] === 0x42 &&
    body[11] === 0x50
  ) {
    return { mimeType: "image/webp" };
  }

  throw new ValidationError("File content is not a valid JPEG, PNG, GIF, or WebP image");
}
