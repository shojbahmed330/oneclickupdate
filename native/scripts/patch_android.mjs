// Patches the Android identity of the pinned Flutter base.
//
// Usage: node native/scripts/patch_android.mjs <appDir> <appName> <packageId> <versionName> <versionCode>

import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";

const PACKAGE_ID = /^[a-z][a-z0-9_]*(\.[a-z][a-z0-9_]*)+$/;
const VERSION_NAME = /^\d+\.\d+\.\d+$/;

function fail(message) {
  console.error(message);
  process.exit(1);
}

function escapeXml(value) {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&apos;");
}

const [, , appDir, appName, packageId, versionName, versionCodeRaw] = process.argv;

if (!appDir || !appName || !packageId || !versionName || !versionCodeRaw) {
  console.error(
    "usage: node patch_android.mjs <appDir> <appName> <packageId> <versionName> <versionCode>",
  );
  process.exit(2);
}

if (!PACKAGE_ID.test(packageId)) fail(`invalid package id: ${packageId}`);
if (!VERSION_NAME.test(versionName)) fail(`invalid version name: ${versionName}`);
const versionCode = Number(versionCodeRaw);
if (!Number.isInteger(versionCode) || versionCode <= 0) {
  fail(`invalid version code: ${versionCodeRaw}`);
}
if (appName.length > 80) fail("app name is longer than 80 characters");

const androidDir = path.join(appDir, "android", "app");
const gradleKts = path.join(androidDir, "build.gradle.kts");
const gradleGroovy = path.join(androidDir, "build.gradle");
let gradlePath = gradleKts;
let gradle = await readFile(gradleKts, "utf8").catch(() => null);
if (gradle === null) {
  gradlePath = gradleGroovy;
  gradle = await readFile(gradleGroovy, "utf8").catch(() => null);
}
if (gradle === null) fail(`no Android build.gradle(.kts) under ${androidDir}`);

const isKts = gradlePath.endsWith(".kts");
const assignment = (name, value) =>
  isKts ? `${name} = ${value}` : `${name} ${value}`;

const applicationIdPattern = isKts
  ? /applicationId\s*=\s*"[^"]*"/
  : /applicationId\s+"[^"]*"/;
const versionCodePattern = isKts
  ? /versionCode\s*=\s*(?:flutter\.versionCode|\d+)/
  : /versionCode\s+(?:flutter\.versionCode|\d+)/;
const versionNamePattern = isKts
  ? /versionName\s*=\s*(?:flutter\.versionName|"[^"]*")/
  : /versionName\s+(?:flutter\.versionName|"[^"]*")/;

if (!applicationIdPattern.test(gradle)) fail("applicationId not found in Gradle file");

gradle = gradle
  .replace(applicationIdPattern, assignment("applicationId", `"${packageId}"`))
  .replace(versionCodePattern, assignment("versionCode", String(versionCode)))
  .replace(versionNamePattern, assignment("versionName", `"${versionName}"`));

await writeFile(gradlePath, gradle, "utf8");

const manifestPath = path.join(
  androidDir,
  "src",
  "main",
  "AndroidManifest.xml",
);
const manifest = await readFile(manifestPath, "utf8");
const labelPattern = /android:label="[^"]*"/;
if (!labelPattern.test(manifest)) fail("android:label not found in AndroidManifest.xml");
await writeFile(
  manifestPath,
  manifest.replace(labelPattern, `android:label="${escapeXml(appName)}"`),
  "utf8",
);

console.log(
  `patched ${path.relative(appDir, gradlePath)} and AndroidManifest.xml ` +
    `(package=${packageId}, version=${versionName}+${versionCode})`,
);
