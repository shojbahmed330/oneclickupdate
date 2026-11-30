// Receives the finished APK from the GitHub Action and stores it in the
// private apk-builds bucket under native/{build_id}/. Returns a 7-day signed
// URL and records it on native_builds.
//
// POST /native-build-upload?build_id=...&kind=apk  (raw binary body)
// Header: x-build-secret

import { withSentry } from "../_shared/sentry.ts";
import {
  adminClient,
  hasValidBuildSecret,
  jsonResponse,
  NATIVE_CORS,
} from "../_shared/nativeBuild.ts";

Deno.serve(withSentry("native-build-upload", async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: NATIVE_CORS });
  if (req.method !== "POST") return jsonResponse({ error: "Method not allowed" }, 405);
  if (!hasValidBuildSecret(req)) return jsonResponse({ error: "Forbidden" }, 403);

  const url = new URL(req.url);
  const buildId = url.searchParams.get("build_id");
  const kind = (url.searchParams.get("kind") || "apk").toLowerCase();
  if (!buildId) return jsonResponse({ error: "build_id required" }, 400);
  if (kind !== "apk" && kind !== "aab") {
    return jsonResponse({ error: "kind must be apk or aab" }, 400);
  }

  const bytes = new Uint8Array(await req.arrayBuffer());
  if (bytes.byteLength === 0) return jsonResponse({ error: "empty body" }, 400);

  const admin = adminClient();

  const { data: build } = await admin
    .from("native_builds")
    .select("id, project_id")
    .eq("id", buildId)
    .maybeSingle();
  if (!build) return jsonResponse({ error: "Build not found" }, 404);

  const path = `native/${buildId}/app-${kind}.${kind}`;
  const contentType = kind === "aab"
    ? "application/octet-stream"
    : "application/vnd.android.package-archive";

  const { error: uploadError } = await admin.storage
    .from("apk-builds")
    .upload(path, bytes, { contentType, upsert: true });
  if (uploadError) {
    return jsonResponse({ error: "Upload failed", detail: uploadError.message }, 500);
  }

  const { data: signed, error: signError } = await admin.storage
    .from("apk-builds")
    .createSignedUrl(path, 60 * 60 * 24 * 7);
  if (signError || !signed?.signedUrl) {
    return jsonResponse({ error: "Sign failed", detail: signError?.message }, 500);
  }

  const patch = kind === "aab"
    ? { aab_url: signed.signedUrl }
    : { apk_url: signed.signedUrl };
  await admin.from("native_builds").update(patch).eq("id", buildId);

  return jsonResponse({ url: signed.signedUrl, size: bytes.byteLength, path });
}));
