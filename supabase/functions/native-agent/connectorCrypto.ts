// AES-GCM encryption for connector secrets. The key is provided by the Edge
// function environment and is never stored with the ciphertext.

const encoder = new TextEncoder();
const decoder = new TextDecoder();

function decodeKey(base64: string): Uint8Array {
  const normalized = base64.trim();
  const bytes = Uint8Array.from(atob(normalized), (char) => char.charCodeAt(0));
  if (bytes.length !== 32) {
    throw new Error("CONNECTOR_ENCRYPTION_KEY must be 32 bytes (base64)");
  }
  return bytes;
}

function toBase64(bytes: Uint8Array): string {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}

export async function encryptSecret(
  plaintext: string,
  base64Key: string,
): Promise<string> {
  const key = await crypto.subtle.importKey(
    "raw",
    decodeKey(base64Key) as BufferSource,
    { name: "AES-GCM" },
    false,
    ["encrypt"],
  );
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const cipher = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv },
    key,
    encoder.encode(plaintext),
  );
  return `v1.${toBase64(iv)}.${toBase64(new Uint8Array(cipher))}`;
}

export async function decryptSecret(
  payload: string,
  base64Key: string,
): Promise<string> {
  const [version, ivB64, cipherB64] = payload.split(".");
  if (version !== "v1" || !ivB64 || !cipherB64) {
    throw new Error("invalid encrypted secret format");
  }
  const key = await crypto.subtle.importKey(
    "raw",
    decodeKey(base64Key) as BufferSource,
    { name: "AES-GCM" },
    false,
    ["decrypt"],
  );
  const iv = Uint8Array.from(atob(ivB64), (char) => char.charCodeAt(0));
  const cipher = Uint8Array.from(atob(cipherB64), (char) => char.charCodeAt(0));
  const plain = await crypto.subtle.decrypt(
    { name: "AES-GCM", iv },
    key,
    cipher,
  );
  return decoder.decode(plain);
}
