// Prepares a signed upload URL, PUTs the APK straight to Supabase Storage and
// prints the storage path. The webhook turns the path into a download URL.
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
const prepareUrl =
  `${origin}/functions/v1/native-build-upload` +
  `?build_id=${encodeURIComponent(buildId)}&kind=apk&action=prepare`;

const prepare = await fetch(prepareUrl, {
  method: "POST",
  headers: { "x-build-secret": secret },
});
const prepareText = await prepare.text();
if (!prepare.ok) {
  fail(`prepare failed (HTTP ${prepare.status}): ${prepareText}`);
}

let uploadUrl = "";
let path = "";
try {
  const data = JSON.parse(prepareText);
  uploadUrl = data.uploadUrl || "";
  path = data.path || "";
} catch {
  fail(`prepare response was not JSON: ${prepareText.slice(0, 300)}`);
}
if (!uploadUrl || !path) fail("prepare response did not include uploadUrl/path");

const apk = await readFile(apkPath);
const put = await fetch(uploadUrl, {
  method: "PUT",
  headers: {
    "content-type": "application/vnd.android.package-archive",
  },
  body: apk,
});
const putText = await put.text();
if (!put.ok) fail(`storage upload failed (HTTP ${put.status}): ${putText}`);

console.log(path);
