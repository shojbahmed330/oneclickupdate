// Deferred secret tools: the agent records what it needs, the user provides it
// through the existing secrets UI, and the build injects it server-side.

import { ToolError } from "./fs.ts";

const SECRET_NAME = /^[A-Z][A-Z0-9_]*$/;

export async function requestSecretTool(
  admin: any,
  ctx: { projectId: string; userId: string; runId: string },
  input: { name: string; label?: string; why_needed?: string; description?: string },
): Promise<{ request_id: string; status: string; message: string }> {
  if (!SECRET_NAME.test(input.name ?? "")) {
    throw new ToolError("name must be UPPER_SNAKE_CASE, e.g. OPENWEATHER_KEY");
  }

  const { data, error } = await admin
    .from("agent_secret_requests")
    .insert({
      project_id: ctx.projectId,
      user_id: ctx.userId,
      run_id: ctx.runId,
      secret_name: input.name,
      label: input.label ?? input.name,
      description: input.description ?? "",
      why_needed: input.why_needed ?? "",
    })
    .select("id, status")
    .single();
  if (error || !data) throw new ToolError(`could not create secret request: ${error?.message}`);

  return {
    request_id: data.id,
    status: data.status,
    message: "The user will be asked to provide this secret. Continue with the rest of the app.",
  };
}

export async function checkSecretStatusTool(
  admin: any,
  ctx: { projectId: string; userId: string },
  input: { name: string },
): Promise<{ name: string; status: string }> {
  const { data, error } = await admin
    .from("agent_secret_requests")
    .select("status")
    .eq("project_id", ctx.projectId)
    .eq("user_id", ctx.userId)
    .eq("secret_name", input.name)
    .order("created_at", { ascending: false })
    .limit(1);
  if (error) throw new ToolError(`could not read secret request: ${error.message}`);
  return { name: input.name, status: data?.[0]?.status ?? "missing" };
}
