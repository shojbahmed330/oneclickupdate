// Uploads a built APK to the native-build-upload function and prints its URL.
//
// Usage: node native/scripts/upload_apk.mjs <callbackUrl> <buildId> <secret> <apkPath>

import { readFile } from "node:fs/promises";

function fail(message) {
  console.error(message);
  process.exit(1);
}

const [, , callbackUrl, buildId, secret, apkPath] = process.argv;
if (!callbackUrl || !buildId || !secret || !apkPath) {
  console.error(
    "usage: node upload_apk.mjs <callbackUrl> <buildId> <secret> <apkPath>",
  );
  process.exit(2);
}

const origin = new URL(callbackUrl).origin;
const uploadUrl =
  `${origin}/functions/v1/native-build-upload` +
  `?build_id=${encodeURIComponent(buildId)}&kind=apk`;

const apk = await readFile(apkPath);

// Raw binary body, matching the native-build-upload contract
// (POST ?build_id=...&kind=apk, x-build-secret).
const response = await fetch(uploadUrl, {
  method: "POST",
  headers: {
    "content-type": "application/vnd.android.package-archive",
    "x-build-secret": secret,
  },
  body: apk,
});

const text = await response.text();
if (!response.ok) fail(`upload failed (HTTP ${response.status}): ${text}`);

let url = "";
try {
  url = JSON.parse(text).url || "";
} catch {
  fail(`upload response was not JSON: ${text.slice(0, 500)}`);
}
if (!url) fail("upload response did not include a url");

console.log(url);
