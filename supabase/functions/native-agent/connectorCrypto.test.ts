import { assertEquals, assertRejects } from "https://deno.land/std@0.224.0/assert/mod.ts";

import { decryptSecret, encryptSecret } from "./connectorCrypto.ts";

function key(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  return btoa(String.fromCharCode(...bytes));
}

Deno.test("connector secrets round-trip with AES-GCM", async () => {
  const base64Key = key();
  const encrypted = await encryptSecret("sbp_example_token", base64Key);
  assertEquals(encrypted.startsWith("v1."), true);
  assertEquals(await decryptSecret(encrypted, base64Key), "sbp_example_token");
});

Deno.test("a different key cannot decrypt the secret", async () => {
  const encrypted = await encryptSecret("secret", key());
  await assertRejects(() => decryptSecret(encrypted, key()));
});

Deno.test("invalid ciphertext format is rejected", async () => {
  await assertRejects(() => decryptSecret("not-a-secret", key()));
});
