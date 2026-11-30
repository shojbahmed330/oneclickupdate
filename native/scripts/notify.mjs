// Posts a build event to the native-build-webhook function.
//
// Usage: node native/scripts/notify.mjs <callbackUrl> <buildId> <secret> <event> [stepKey] [detail] [raw]
//
// Set APK_URL / AAB_URL in the environment to attach artifact URLs.

const [, , callbackUrl, buildId, secret, event, stepKey, detail, raw] =
  process.argv;

if (!callbackUrl || !buildId || !secret || !event) {
  console.error(
    "usage: node notify.mjs <callbackUrl> <buildId> <secret> <event> [stepKey] [detail] [raw]",
  );
  process.exit(2);
}

const body = { build_id: buildId, event };
if (stepKey) body.step_key = stepKey;
if (detail) body.detail = detail.slice(0, 4000);
if (event === "build_failed") {
  body.error = {
    stage: stepKey || "build",
    message: detail || "Build failed",
    raw: (raw || "").slice(0, 12000),
  };
}
if (process.env.APK_URL) body.apk_url = process.env.APK_URL;
if (process.env.APK_PATH) body.apk_path = process.env.APK_PATH;
if (process.env.AAB_URL) body.aab_url = process.env.AAB_URL;
if (process.env.APK_SIZE) body.apk_size_bytes = Number(process.env.APK_SIZE);

const payload = JSON.stringify(body);
let lastError = "";

for (let attempt = 1; attempt <= 3; attempt += 1) {
  try {
    const response = await fetch(callbackUrl, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-build-secret": secret,
      },
      body: payload,
    });
    if (response.ok) {
      console.log(`notified ${event}`);
      process.exit(0);
    }
    lastError = `HTTP ${response.status}: ${await response.text()}`;
  } catch (error) {
    lastError = error instanceof Error ? error.message : String(error);
  }
  if (attempt < 3) {
    await new Promise((resolve) => setTimeout(resolve, 2000));
  }
}

console.error(`notify failed: ${lastError}`);
process.exit(1);
