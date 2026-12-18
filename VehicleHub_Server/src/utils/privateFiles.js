// VehicleHub/VehicleHub_Server/src/utils/privateFiles.js
// ============================================================
// ID photos (PAN / masked Aadhaar) of people selling from the Motor Konnect app.
// The storage bucket is public, so these photos are ENCRYPTED on this server first: whoever gets the
// file's link only gets unreadable bytes. They are opened again only for a signed-in admin.
//
// .env:  SELLER_ID_SECRET   at least 32 random characters. Keep it safe and never change it:
//                           photos saved with the old value can't be opened any more.
// ============================================================
import crypto from "crypto";
import { storeUpload, readStoredFile } from "./storeUpload.js";

const secret = () => String(process.env.SELLER_ID_SECRET || "").trim();
export const privateFilesReady = () => secret().length >= 32;
const key = () => crypto.createHash("sha256").update(`seller-id:${secret()}`).digest();

/** Real image type from the file's first bytes; the name and type sent by the client are not trusted */
export const imageType = (b) => {
  if (!b || b.length < 12) return null;
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "image/jpeg";
  if (b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return "image/png";
  if (b.toString("latin1", 0, 4) === "RIFF" && b.toString("latin1", 8, 12) === "WEBP") return "image/webp";
  return null;
};

// Stored bytes: iv (12) + auth tag (16) + encrypted photo. The owner id is part of the check, so a
// file can't be opened as someone else's.
export const storePrivateImage = async (buffer, ownerId) => {
  if (!privateFilesReady()) {
    throw Object.assign(new Error("ID check is not set up yet. Please try again later."), { statusCode: 409 });
  }
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", key(), iv);
  cipher.setAAD(Buffer.from(ownerId));
  const body = Buffer.concat([cipher.update(buffer), cipher.final()]);
  return storeUpload({ buffer: Buffer.concat([iv, cipher.getAuthTag(), body]), originalname: "id.bin", mimetype: "application/octet-stream" }, "private-ids");
};

/** -> "data:image/jpeg;base64,..." for the admin panel */
export const openPrivateImage = async (url, ownerId) => {
  const stored = await readStoredFile(url);
  const decipher = crypto.createDecipheriv("aes-256-gcm", key(), stored.subarray(0, 12));
  decipher.setAAD(Buffer.from(ownerId));
  decipher.setAuthTag(stored.subarray(12, 28));
  const photo = Buffer.concat([decipher.update(stored.subarray(28)), decipher.final()]);
  return `data:${imageType(photo) || "image/jpeg"};base64,${photo.toString("base64")}`;
};

/**
 * Phone photos can carry the GPS position where they were taken, which would give away a location the
 * seller chose to hide. Removes that information from a JPEG and keeps only its rotation.
 */
export const stripPhotoLocation = (b) => {
  if (imageType(b) !== "image/jpeg") return b;
  const kept = [];
  let rotation = null; // the first one found counts
  let at = 2;
  while (at + 4 <= b.length && b[at] === 0xff && b[at + 1] !== 0xda) {
    const marker = b[at + 1];
    const size = b.readUInt16BE(at + 2);
    const end = at + 2 + size;
    if (size < 2 || end > b.length) return b; // not a layout we understand: leave the photo as it is
    const info = marker === 0xe1 || marker === 0xed; // EXIF / XMP / IPTC
    if (!rotation && marker === 0xe1 && b.toString("latin1", at + 4, at + 10) === "Exif\0\0") rotation = exifRotation(b.subarray(at + 10, end));
    if (!info) kept.push(b.subarray(at, end));
    at = end;
  }
  const exif = [];
  if (rotation > 1) {
    // Smallest EXIF block that still says how the photo is turned
    exif.push(Buffer.from([0xff, 0xe1, 0, 34, 0x45, 0x78, 0x69, 0x66, 0, 0, 0x4d, 0x4d, 0, 42, 0, 0, 0, 8, 0, 1, 0x01, 0x12, 0, 3, 0, 0, 0, 1, 0, rotation, 0, 0, 0, 0, 0, 0]));
  }
  return Buffer.concat([b.subarray(0, 2), ...exif, ...kept, b.subarray(at)]);
};

const exifRotation = (tiff) => {
  try {
    const le = tiff.toString("latin1", 0, 2) === "II";
    const u16 = (o) => (le ? tiff.readUInt16LE(o) : tiff.readUInt16BE(o));
    const start = le ? tiff.readUInt32LE(4) : tiff.readUInt32BE(4);
    for (let i = 0; i < u16(start); i += 1) {
      const entry = start + 2 + i * 12;
      if (u16(entry) === 0x0112) { const v = u16(entry + 8); return v >= 1 && v <= 8 ? v : null; }
    }
  } catch { /* damaged EXIF: ignore it */ }
  return null;
};
