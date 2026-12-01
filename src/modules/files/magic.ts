const MAGIC_BYTES: Record<string, Uint8Array[]> = {
  pdf: [new Uint8Array([0x25, 0x50, 0x44, 0x46])],
  png: [
    new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  ],
  jpg: [new Uint8Array([0xff, 0xd8, 0xff])],
  jpeg: [new Uint8Array([0xff, 0xd8, 0xff])],
  tif: [
    new Uint8Array([0x49, 0x49, 0x2a, 0x00]),
    new Uint8Array([0x4d, 0x4d, 0x00, 0x2a]),
  ],
  tiff: [
    new Uint8Array([0x49, 0x49, 0x2a, 0x00]),
    new Uint8Array([0x4d, 0x4d, 0x00, 0x2a]),
  ],
};

function startsWith(bytes: Uint8Array, magic: Uint8Array): boolean {
  if (bytes.length < magic.length) return false;
  for (let i = 0; i < magic.length; i++) {
    if (bytes[i] !== magic[i]) return false;
  }
  return true;
}

export function matchesMagicBytes(
  bytes: Uint8Array,
  extension: string,
): boolean | null {
  const magics = MAGIC_BYTES[extension];
  if (!magics) return null;
  return magics.some((m) => startsWith(bytes, m));
}

export async function fileMatchesMagicBytes(
  file: File,
): Promise<boolean | null> {
  const ext = file.name.split(".").pop()?.toLowerCase() ?? "";
  const known = MAGIC_BYTES[ext] !== undefined;
  if (!known) return null;

  const header = new Uint8Array(await file.slice(0, 8).arrayBuffer());
  return matchesMagicBytes(header, ext);
}
