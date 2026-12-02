export const MAX_AVATAR_FILE_SIZE = 5 * 1024 * 1024;
export const MAX_AVATAR_DATA_URL_SIZE = 2 * 1024 * 1024;
export const SUPPORTED_AVATAR_MIME_TYPES = Object.freeze([
  "image/jpeg",
  "image/png",
  "image/webp"
]);

function bytesMatch(bytes, offset, expected) {
  return expected.every((value, index) => bytes[offset + index] === value);
}

function detectImageMime(bytes) {
  if (bytes.length >= 3 && bytesMatch(bytes, 0, [0xff, 0xd8, 0xff])) return "image/jpeg";
  if (bytes.length >= 24 && bytesMatch(bytes, 0, [137, 80, 78, 71, 13, 10, 26, 10]) &&
      bytesMatch(bytes, 12, [73, 72, 68, 82])) return "image/png";
  if (bytes.length >= 16 && bytesMatch(bytes, 0, [82, 73, 70, 70]) &&
      bytesMatch(bytes, 8, [87, 69, 66, 80])) return "image/webp";
  return null;
}

function hasCompleteImageStructure(bytes, mime) {
  if (mime === "image/jpeg") {
    return bytes.length >= 4 && bytes[bytes.length - 2] === 0xff && bytes[bytes.length - 1] === 0xd9;
  }
  if (mime === "image/png") {
    return bytes.length >= 45 &&
      bytesMatch(bytes, bytes.length - 8, [73, 69, 78, 68, 174, 66, 96, 130]);
  }
  if (mime === "image/webp") {
    const declaredLength = bytes[4] | (bytes[5] << 8) | (bytes[6] << 16) | (bytes[7] << 24);
    return declaredLength + 8 === bytes.length;
  }
  return false;
}

function toUint8Array(value) {
  if (value instanceof Uint8Array) return value;
  if (value instanceof ArrayBuffer) return new Uint8Array(value);
  return new Uint8Array(value.buffer, value.byteOffset, value.byteLength);
}

export async function validateAvatarFile(file) {
  if (!file || typeof file.size !== "number" || file.size <= 0) {
    throw new TypeError("Seleccione um ficheiro de imagem válido.");
  }
  if (file.size > MAX_AVATAR_FILE_SIZE) {
    throw new RangeError("A fotografia não pode exceder 5 MB.");
  }
  if (!SUPPORTED_AVATAR_MIME_TYPES.includes(file.type)) {
    throw new TypeError("Formato não suportado. Utilize JPG, PNG ou WEBP.");
  }

  const bytes = toUint8Array(await file.arrayBuffer());
  const detectedMime = detectImageMime(bytes);
  if (detectedMime !== file.type || !hasCompleteImageStructure(bytes, detectedMime)) {
    throw new TypeError("O conteúdo do ficheiro não corresponde a uma imagem JPG, PNG ou WEBP válida.");
  }
  return detectedMime;
}

export function isValidAvatarDataUrl(value) {
  if (typeof value !== "string" || value.length > MAX_AVATAR_DATA_URL_SIZE) return false;
  const match = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/]+={0,2})$/.exec(value);
  if (!match || match[2].length % 4 !== 0) return false;

  try {
    const decoded = atob(match[2]);
    if (!decoded.length) return false;
    const bytes = Uint8Array.from(decoded, (character) => character.charCodeAt(0));
    const mime = detectImageMime(bytes);
    return mime === match[1] && hasCompleteImageStructure(bytes, mime);
  } catch {
    return false;
  }
}

function blobToDataUrl(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(reader.error || new Error("Não foi possível preparar a imagem."));
    reader.readAsDataURL(blob);
  });
}

export async function processAvatarFile(file) {
  await validateAvatarFile(file);
  if (typeof createImageBitmap !== "function") {
    throw new Error("Este navegador não suporta o processamento da fotografia.");
  }

  const bitmap = await createImageBitmap(file);
  try {
    if (!bitmap.width || !bitmap.height) {
      throw new TypeError("A imagem não possui dimensões válidas.");
    }
    const scale = Math.min(1, 512 / Math.max(bitmap.width, bitmap.height));
    const width = Math.max(1, Math.round(bitmap.width * scale));
    const height = Math.max(1, Math.round(bitmap.height * scale));
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Não foi possível processar a fotografia.");
    context.drawImage(bitmap, 0, 0, width, height);
    const blob = await new Promise((resolve, reject) => {
      canvas.toBlob(
        (result) => result ? resolve(result) : reject(new Error("Não foi possível comprimir a fotografia.")),
        "image/jpeg",
        0.82
      );
    });
    const dataUrl = await blobToDataUrl(blob);
    if (!isValidAvatarDataUrl(dataUrl)) {
      throw new Error("A fotografia processada não é válida.");
    }
    return dataUrl;
  } finally {
    bitmap.close?.();
  }
}
