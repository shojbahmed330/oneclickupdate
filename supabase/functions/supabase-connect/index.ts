// Supabase connector for user-provided projects.
// Actions: validate | save | list | delete
// The PAT is encrypted with CONNECTOR_ENCRYPTION_KEY and stored in a
// service-role-only table. It is never returned to the client.

import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";

import {
  adminClient,
  jsonResponse,
  NATIVE_CORS,
} from "../_shared/nativeBuild.ts";
import { withSentry } from "../_shared/sentry.ts";
import { encryptSecret } from "../native-agent/connectorCrypto.ts";
import { validateSupabaseConnection } from "../native-agent/supabaseConnector.ts";
import { validatePatAccess } from "../native-agent/supabasePat.ts";

Deno.serve(withSentry("supabase-connect", async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: NATIVE_CORS });
  if (req.method !== "POST") return jsonResponse({ error: "Method not allowed" }, 405);

  const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY")!;
  const userClient = createClient(supabaseUrl, anonKey, {
    global: { headers: { Authorization: req.headers.get("Authorization") ?? "" } },
  });
  const { data: userData, error: userError } = await userClient.auth.getUser();
  if (userError || !userData.user) {
    return jsonResponse({ error: "Unauthorized" }, 401);
  }
  const userId = userData.user.id;
  const admin = adminClient();

  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return jsonResponse({ error: "Invalid JSON" }, 400);
  }
  const action = String(body.action ?? "validate");

  if (action === "validate") {
    const projectUrl = String(body.projectUrl ?? "");
    const anon = String(body.anonKey ?? "");
    const result = await validateSupabaseConnection({
      projectUrl,
      anonKey: anon,
    });
    return jsonResponse(result, result.ok ? 200 : 400);
  }

  if (action === "save") {
    const projectUrl = String(body.projectUrl ?? "");
    const anon = String(body.anonKey ?? "");
    const pat = String(body.pat ?? "");
    const connection = await validateSupabaseConnection({
      projectUrl,
      anonKey: anon,
    });
    if (!connection.ok || !connection.projectRef) {
      return jsonResponse({ error: connection.error ?? "invalid_connection" }, 400);
    }
    const patResult = await validatePatAccess(connection.projectRef, pat);
    if (!patResult.ok) {
      return jsonResponse({ error: patResult.error ?? "pat_forbidden" }, 400);
    }
    const encryptionKey = Deno.env.get("CONNECTOR_ENCRYPTION_KEY") ?? "";
    if (!encryptionKey) {
      return jsonResponse({ error: "connector_encryption_not_configured" }, 500);
    }

    let encrypted: string;
    try {
      encrypted = await encryptSecret(pat, encryptionKey);
    } catch (error) {
      return jsonResponse({
        error: "connector_encryption_failed",
        message: error instanceof Error ? error.message : String(error),
      }, 500);
    }

    const { data: saved, error: saveError } = await admin
      .from("supabase_connections")
      .upsert({
        user_id: userId,
        project_ref: connection.projectRef,
        project_url: projectUrl.replace(/\/$/, ""),
        anon_key: anon,
        status: "active",
        updated_at: new Date().toISOString(),
      }, { onConflict: "user_id,project_ref" })
      .select("id, project_ref, project_url, status")
      .single();
    if (saveError || !saved) {
      return jsonResponse({ error: "could_not_save_connection", detail: saveError?.message }, 500);
    }

    const { error: secretError } = await admin
      .from("supabase_connection_secrets")
      .upsert({
        connection_id: saved.id,
        secret_kind: "pat",
        encrypted_secret: encrypted,
        updated_at: new Date().toISOString(),
      }, { onConflict: "connection_id" });
    if (secretError) {
      return jsonResponse({ error: "could_not_save_secret", detail: secretError.message }, 500);
    }

    return jsonResponse({ ok: true, connection: saved });
  }

  if (action === "list") {
    const { data, error } = await admin
      .from("supabase_connections")
      .select("id, project_ref, project_url, status, created_at")
      .eq("user_id", userId)
      .order("created_at", { ascending: false });
    if (error) return jsonResponse({ error: "could_not_list", detail: error.message }, 500);
    return jsonResponse({ connections: data ?? [] });
  }

  if (action === "delete") {
    const id = String(body.connectionId ?? "");
    if (!id) return jsonResponse({ error: "connectionId required" }, 400);
    const { error } = await admin
      .from("supabase_connections")
      .delete()
      .eq("id", id)
      .eq("user_id", userId);
    if (error) return jsonResponse({ error: "could_not_delete", detail: error.message }, 500);
    return jsonResponse({ ok: true });
  }

  return jsonResponse({ error: "unknown_action" }, 400);
}));
