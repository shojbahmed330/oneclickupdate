// Supabase connector for user-provided projects.
// Actions: validate | save | list | delete | provision
// The PAT is encrypted with CONNECTOR_ENCRYPTION_KEY and stored in a
// service-role-only table. It is never returned to the client.

import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";

import {
  adminClient,
  jsonResponse,
  NATIVE_CORS,
} from "../_shared/nativeBuild.ts";
import { withSentry } from "../_shared/sentry.ts";
import { SBOAUTH_API_BASE } from "../_shared/sboauth.ts";
import { decryptSecret, encryptSecret } from "../native-agent/connectorCrypto.ts";
import { validateSupabaseConnection } from "../native-agent/supabaseConnector.ts";
import { validatePatAccess } from "../native-agent/supabasePat.ts";
import {
  buildCloudSchemaSql,
  buildSupabaseMigration,
  cloudTablesFromSpec,
} from "../native-agent/supabaseSchema.ts";
import type { AppSpec } from "../_shared/nativeTypes.ts";

async function patQuery(
  projectRef: string,
  pat: string,
  query: string,
): Promise<{ ok: boolean; status: number; body: unknown }> {
  const response = await fetch(
    `https://api.supabase.com/v1/projects/${projectRef}/database/query`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${pat}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ query }),
    },
  );
  let body: unknown = null;
  try {
    body = await response.json();
  } catch {
    body = null;
  }
  return { ok: response.ok, status: response.status, body };
}

Deno.serve(withSentry("supabase-connect", async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: NATIVE_CORS });
  if (req.method !== "POST") return jsonResponse({ error: "Method not allowed" }, 405);

  const admin = adminClient();
  const adminSecret = Deno.env.get("CONNECTOR_ADMIN_SECRET") ?? "";
  const isAdmin = Boolean(
    adminSecret && req.headers.get("x-connector-admin-secret") === adminSecret,
  );

  let userId = "";
  if (!isAdmin) {
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY")!;
    const userClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: req.headers.get("Authorization") ?? "" } },
    });
    const { data: userData, error: userError } = await userClient.auth.getUser();
    if (userError || !userData.user) {
      return jsonResponse({ error: "Unauthorized" }, 401);
    }
    userId = userData.user.id;
  }

  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return jsonResponse({ error: "Invalid JSON" }, 400);
  }
  const action = String(body.action ?? "validate");

  if (action === "provision") {
    if (!isAdmin && !userId) return jsonResponse({ error: "Forbidden" }, 403);
    const connectionId = String(body.connectionId ?? "");
    const projectId = String(body.projectId ?? "");
    if (!connectionId || !projectId) {
      return jsonResponse({ error: "connectionId and projectId required" }, 400);
    }

    const { data: connection } = await admin
      .from("supabase_connections")
      .select("id, user_id, project_ref, project_url, status")
      .eq("id", connectionId)
      .maybeSingle();
    if (!connection) return jsonResponse({ error: "connection_not_found" }, 404);
    if (!isAdmin && connection.user_id !== userId) {
      return jsonResponse({ error: "Forbidden" }, 403);
    }
    if (connection.status !== "active") {
      return jsonResponse({ error: "connection_not_active" }, 400);
    }

    const { data: secretRow } = await admin
      .from("supabase_connection_secrets")
      .select("encrypted_secret, secret_kind")
      .eq("connection_id", connectionId)
      .maybeSingle();
    if (!secretRow || secretRow.secret_kind !== "pat") {
      return jsonResponse({ error: "connection_secret_missing" }, 400);
    }
    const encryptionKey = Deno.env.get("CONNECTOR_ENCRYPTION_KEY") ?? "";
    if (!encryptionKey) {
      return jsonResponse({ error: "connector_encryption_not_configured" }, 500);
    }

    let pat: string;
    try {
      pat = await decryptSecret(secretRow.encrypted_secret, encryptionKey);
    } catch {
      return jsonResponse({ error: "connection_secret_unreadable" }, 500);
    }
    const patCheck = await validatePatAccess(connection.project_ref, pat);
    if (!patCheck.ok) {
      return jsonResponse({ error: patCheck.error ?? "pat_forbidden" }, 400);
    }

    const { data: specRow } = await admin
      .from("app_specs")
      .select("spec")
      .eq("project_id", projectId)
      .maybeSingle();
    if (!specRow?.spec) return jsonResponse({ error: "app_spec_missing" }, 404);

    const cloud = body.cloud === true;
    if (!cloud) {
      const existing = await patQuery(
        connection.project_ref,
        pat,
        "select table_name from information_schema.tables " +
          "where table_schema = 'public' and table_type = 'BASE TABLE' " +
          "order by table_name",
      );
      if (!existing.ok) {
        return jsonResponse({ error: "schema_inspect_failed", status: existing.status }, 400);
      }
      const tables = Array.isArray(existing.body)
        ? (existing.body as Array<{ table_name: string }>).map((row) => row.table_name)
        : [];
      if (tables.length > 0) {
        return jsonResponse({ error: "project_not_empty", tables }, 409);
      }
    }

    const sql = cloud
      ? buildCloudSchemaSql(specRow.spec as AppSpec, projectId)
      : buildSupabaseMigration(specRow.spec as AppSpec);
    const applied = await patQuery(connection.project_ref, pat, sql);
    if (!applied.ok) {
      return jsonResponse({
        error: "schema_apply_failed",
        status: applied.status,
        message: typeof applied.body === "object" && applied.body
          ? String((applied.body as Record<string, unknown>).message ?? "")
          : "",
      }, 400);
    }
    return jsonResponse({
      ok: true,
      projectRef: connection.project_ref,
      applied: true,
      cloud,
      tables: cloud
        ? cloudTablesFromSpec(specRow.spec as AppSpec, projectId).map((table) => table.table)
        : undefined,
    });
  }

  if (action === "cloud-verify") {
    if (!isAdmin && !userId) return jsonResponse({ error: "Forbidden" }, 403);
    const connectionId = String(body.connectionId ?? "");
    const projectId = String(body.projectId ?? "");
    if (!connectionId || !projectId) {
      return jsonResponse({ error: "connectionId and projectId required" }, 400);
    }

    const { data: connection } = await admin
      .from("supabase_connections")
      .select("id, user_id, project_ref, project_url, anon_key, status")
      .eq("id", connectionId)
      .maybeSingle();
    if (!connection) return jsonResponse({ error: "connection_not_found" }, 404);
    if (!isAdmin && connection.user_id !== userId) {
      return jsonResponse({ error: "Forbidden" }, 403);
    }
    if (connection.status !== "active") {
      return jsonResponse({ error: "connection_not_active" }, 400);
    }
    const anonKey = String(connection.anon_key ?? "");
    if (!anonKey) return jsonResponse({ error: "connection_anon_key_missing" }, 400);

    const { data: secretRow } = await admin
      .from("supabase_connection_secrets")
      .select("encrypted_secret, secret_kind")
      .eq("connection_id", connectionId)
      .maybeSingle();
    if (!secretRow || secretRow.secret_kind !== "pat") {
      return jsonResponse({ error: "connection_secret_missing" }, 400);
    }
    const encryptionKey = Deno.env.get("CONNECTOR_ENCRYPTION_KEY") ?? "";
    if (!encryptionKey) {
      return jsonResponse({ error: "connector_encryption_not_configured" }, 500);
    }
    let pat: string;
    try {
      pat = await decryptSecret(secretRow.encrypted_secret, encryptionKey);
    } catch {
      return jsonResponse({ error: "connection_secret_unreadable" }, 500);
    }

    const { data: specRow } = await admin
      .from("app_specs")
      .select("spec")
      .eq("project_id", projectId)
      .maybeSingle();
    if (!specRow?.spec) return jsonResponse({ error: "app_spec_missing" }, 404);
    const cloudTables = cloudTablesFromSpec(specRow.spec as AppSpec, projectId);
    const wanted = String(body.table ?? "");
    const table = wanted
      ? cloudTables.find((item) => item.table === wanted)
      : cloudTables[0];
    if (!table) {
      return jsonResponse({ error: "no_cloud_tables", tables: cloudTables.map((item) => item.table) }, 400);
    }
    const base = String(connection.project_url).replace(/\/$/, "");
    const textColumn = table.columns.find((column) => column.type === "text")?.name ?? "title";
    const stamp = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
    const emailA = `oneclick.rls.a.${stamp}@gmail.com`;
    const emailB = `oneclick.rls.b.${stamp}@gmail.com`;
    const password = `Rls-${stamp}-Pass1!`;

    const keysResponse = await fetch(
      `${SBOAUTH_API_BASE}/projects/${connection.project_ref}/api-keys?reveal=true`,
      { headers: { Authorization: `Bearer ${pat}` } },
    );
    const keys = await keysResponse.json().catch(() => []);
    const serviceKey = Array.isArray(keys)
      ? String(
        keys.find((key: any) =>
          key?.name === "service_role" || key?.name === "service_role_key"
        )?.api_key ?? "",
      )
      : "";
    if (!serviceKey) {
      return jsonResponse({ error: "service_role_unavailable" }, 400);
    }

    let userA = "";
    let userB = "";
    let tokenA = "";
    let tokenB = "";
    const cleanup = async () => {
      for (const id of [userA, userB].filter(Boolean)) {
        await fetch(`${base}/auth/v1/admin/users/${id}`, {
          method: "DELETE",
          headers: { apikey: serviceKey, Authorization: `Bearer ${serviceKey}` },
        }).catch(() => {});
      }
    };

    try {
      const createUser = async (email: string) => {
        const response = await fetch(`${base}/auth/v1/admin/users`, {
          method: "POST",
          headers: {
            apikey: serviceKey,
            Authorization: `Bearer ${serviceKey}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ email, password, email_confirm: true }),
        });
        const data = await response.json().catch(() => ({}));
        if (!response.ok) {
          throw new Error(
            `admin create ${response.status}: ${String(data?.msg ?? data?.message ?? "")}`,
          );
        }
        return String(data?.id ?? data?.user?.id ?? "");
      };
      userA = await createUser(emailA);
      userB = await createUser(emailB);
      if (!userA || !userB) throw new Error("admin create returned no user id");

      const signIn = async (email: string) => {
        const response = await fetch(`${base}/auth/v1/token?grant_type=password`, {
          method: "POST",
          headers: { apikey: anonKey, "Content-Type": "application/json" },
          body: JSON.stringify({ email, password }),
        });
        const data = await response.json().catch(() => ({}));
        if (!response.ok) {
          throw new Error(
            `signin ${response.status}: ${String(data?.error_description ?? data?.msg ?? "")}`,
          );
        }
        return String(data?.access_token ?? "");
      };
      tokenA = await signIn(emailA);
      tokenB = await signIn(emailB);
      if (!tokenA || !tokenB) throw new Error("signin returned no access token");

      const insertRow: Record<string, unknown> = { user_id: userA };
      for (const column of table.columns) {
        if (column.type === "text") {
          insertRow[column.name] = column.name === textColumn ? "RLS test row" : "test";
        } else if (column.type === "integer") {
          insertRow[column.name] = 1;
        } else if (column.type === "numeric" || column.type === "double precision") {
          insertRow[column.name] = 1.5;
        } else if (column.type === "boolean") {
          insertRow[column.name] = true;
        } else if (column.type === "timestamptz" || column.type === "date") {
          insertRow[column.name] = new Date().toISOString();
        } else if (column.type === "uuid") {
          insertRow[column.name] = crypto.randomUUID();
        } else if (column.type === "jsonb") {
          insertRow[column.name] = {};
        }
      }
      const insert = await fetch(`${base}/rest/v1/${table.table}`, {
        method: "POST",
        headers: {
          apikey: anonKey,
          Authorization: `Bearer ${tokenA}`,
          "Content-Type": "application/json",
          Prefer: "return=representation",
        },
        body: JSON.stringify(insertRow),
      });
      const insertData = await insert.json().catch(() => []);
      if (!insert.ok) {
        throw new Error(`insert ${insert.status}: ${String((insertData as any)?.message ?? "")}`);
      }

      const crossRead = await fetch(
        `${base}/rest/v1/${table.table}?select=id&user_id=eq.${userA}`,
        { headers: { apikey: anonKey, Authorization: `Bearer ${tokenB}` } },
      );
      const crossRows = await crossRead.json().catch(() => []);
      const ownRead = await fetch(
        `${base}/rest/v1/${table.table}?select=id&user_id=eq.${userA}`,
        { headers: { apikey: anonKey, Authorization: `Bearer ${tokenA}` } },
      );
      const ownRows = await ownRead.json().catch(() => []);
      const anonRead = await fetch(
        `${base}/rest/v1/${table.table}?select=id&limit=1`,
        { headers: { apikey: anonKey } },
      );

      await cleanup();
      return jsonResponse({
        ok: true,
        projectRef: connection.project_ref,
        table: table.table,
        crossUserRows: Array.isArray(crossRows) ? crossRows.length : null,
        ownRows: Array.isArray(ownRows) ? ownRows.length : null,
        anonStatus: anonRead.status,
        cleanedUp: true,
      });
    } catch (error) {
      await cleanup();
      return jsonResponse({
        error: "cloud_verify_failed",
        message: error instanceof Error ? error.message : String(error),
      }, 400);
    }
  }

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
