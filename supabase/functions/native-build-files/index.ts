// Serves the project files snapshot + app identity to the Flutter APK
// workflow. Called with x-build-secret.
// Response: { files: [{ path, content }], app_name, package_id,
//             version_name, version_code }

import { withSentry } from "../_shared/sentry.ts";
import {
  adminClient,
  fallbackPackageId,
  hasValidBuildSecret,
  isAllowedNativePath,
  jsonResponse,
  NATIVE_CORS,
} from "../_shared/nativeBuild.ts";

Deno.serve(withSentry("native-build-files", async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: NATIVE_CORS });
  }
  if (req.method !== "GET") return jsonResponse({ error: "Method not allowed" }, 405);
  if (!hasValidBuildSecret(req)) return jsonResponse({ error: "Forbidden" }, 403);

  const buildId = new URL(req.url).searchParams.get("build_id");
  if (!buildId) return jsonResponse({ error: "build_id required" }, 400);

  const admin = adminClient();

  const { data: build, error: buildError } = await admin
    .from("native_builds")
    .select("id, project_id, run_id, attempt, target")
    .eq("id", buildId)
    .maybeSingle();
  if (buildError) {
    return jsonResponse({ error: "Could not load build", detail: buildError.message }, 500);
  }
  if (!build) return jsonResponse({ error: "Build not found" }, 404);

  const { data: specRow } = await admin
    .from("app_specs")
    .select("spec")
    .eq("project_id", build.project_id)
    .maybeSingle();
  const spec = (specRow?.spec ?? {}) as Record<string, any>;

  const { data: rows, error: filesError } = await admin
    .from("project_files")
    .select("path, content")
    .eq("project_id", build.project_id);
  if (filesError) {
    return jsonResponse({ error: "Could not load files", detail: filesError.message }, 500);
  }

  const files = (rows ?? [])
    .filter((row: any) => isAllowedNativePath(String(row.path ?? "")))
    .map((row: any) => ({ path: String(row.path), content: String(row.content ?? "") }));

  if (files.length === 0) {
    return jsonResponse(
      { error: "Project has no native files yet", detail: "Generate the app first." },
      400,
    );
  }

  return jsonResponse({
    app_name: String(spec.appName ?? "OneClick App").slice(0, 80),
    package_id: String(spec.packageId ?? fallbackPackageId(build.project_id)),
    version_name: String(spec.build?.versionName ?? "1.0.0"),
    version_code: Number(spec.build?.versionCode ?? 1),
    files,
  });
}));
