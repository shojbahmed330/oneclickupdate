import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowLeft, CheckCircle2, Database, Loader2, ShieldCheck, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { useAuth } from "@/hooks/useAuth";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";

type InvokeError = Error & { context?: Response };

type Connection = {
  id: string;
  project_ref: string;
  project_url: string;
  status: string;
  created_at?: string;
};

const errorMessage = (error: unknown) =>
  error instanceof Error ? error.message : String(error);

const SupabaseConnector = () => {
  const navigate = useNavigate();
  const { user, loading: authLoading } = useAuth();
  const [connections, setConnections] = useState<Connection[]>([]);
  const [loadingList, setLoadingList] = useState(true);
  const [projectUrl, setProjectUrl] = useState("");
  const [anonKey, setAnonKey] = useState("");
  const [pat, setPat] = useState("");
  const [busy, setBusy] = useState<"test" | "save" | null>(null);
  const [testedRef, setTestedRef] = useState<string | null>(null);

  useEffect(() => {
    if (!authLoading && !user) navigate("/auth", { replace: true });
  }, [authLoading, user, navigate]);

  const call = useCallback(async (body: Record<string, unknown>) => {
    const { data, error } = await supabase.functions.invoke("supabase-connect", { body });
    if (error) {
      let detail = error.message;
      const context = (error as InvokeError).context;
      if (context) {
        try {
          const payload = await context.json();
          detail = payload?.error ?? payload?.message ?? detail;
        } catch {
          // keep the SDK message
        }
      }
      throw new Error(detail);
    }
    if (data?.error) throw new Error(data.error);
    return data;
  }, []);

  const load = useCallback(async () => {
    setLoadingList(true);
    try {
      const data = await call({ action: "list" });
      setConnections(data.connections ?? []);
    } catch (err: unknown) {
      toast.error("Could not load connections", { description: errorMessage(err) });
    } finally {
      setLoadingList(false);
    }
  }, [call]);

  useEffect(() => {
    if (user) void load();
  }, [user, load]);

  const test = async () => {
    setBusy("test");
    setTestedRef(null);
    try {
      const data = await call({ action: "validate", projectUrl, anonKey });
      setTestedRef(data.projectRef);
      toast.success("Connection works", { description: `Project ${data.projectRef} responded.` });
    } catch (err: unknown) {
      toast.error("Connection failed", { description: errorMessage(err) });
    } finally {
      setBusy(null);
    }
  };

  const save = async () => {
    if (!pat.startsWith("sbp_")) {
      toast.error("Use a Supabase access token", {
        description:
          "The service_role key is not accepted here. Create a PAT at supabase.com/dashboard/account/tokens; it starts with sbp_.",
      });
      return;
    }
    setBusy("save");
    try {
      await call({ action: "save", projectUrl, anonKey, pat });
      setPat("");
      toast.success("Supabase connected", {
        description: "The PAT is encrypted and never shown again.",
      });
      await load();
    } catch (err: unknown) {
      toast.error("Could not save connection", { description: errorMessage(err) });
    } finally {
      setBusy(null);
    }
  };

  const remove = async (id: string) => {
    try {
      await call({ action: "delete", connectionId: id });
      await load();
      toast.success("Connection removed");
    } catch (err: unknown) {
      toast.error("Could not remove", { description: errorMessage(err) });
    }
  };

  return (
    <div className="min-h-[100dvh] bg-background text-foreground">
      <div className="mx-auto max-w-3xl px-4 py-8 space-y-6">
        <div className="flex items-center gap-3">
          <Button variant="ghost" size="icon" onClick={() => navigate(-1)} aria-label="Back">
            <ArrowLeft className="h-4 w-4" />
          </Button>
          <div>
            <h1 className="text-2xl font-semibold">Supabase connector</h1>
            <p className="text-sm text-muted-foreground">
              Connect your own Supabase project. Every generated app writes there.
            </p>
          </div>
        </div>

        <Card className="p-5 space-y-4">
          <div className="flex items-center gap-2">
            <Database className="h-4 w-4 text-primary" />
            <h2 className="font-medium">Connect a project</h2>
          </div>

          <div className="space-y-2">
            <Label htmlFor="project-url">Project URL</Label>
            <Input
              id="project-url"
              placeholder="https://xxxx.supabase.co"
              value={projectUrl}
              onChange={(event) => setProjectUrl(event.target.value)}
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="anon-key">Anon / publishable key</Label>
            <Input
              id="anon-key"
              placeholder="eyJhbGciOi..."
              value={anonKey}
              onChange={(event) => setAnonKey(event.target.value)}
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="pat">Supabase access token (PAT)</Label>
            <Input
              id="pat"
              type="password"
              placeholder="sbp_..."
              value={pat}
              onChange={(event) => setPat(event.target.value)}
            />
            <p className="text-xs text-muted-foreground">
              Not the service_role key. Create a Personal Access Token at
              supabase.com/dashboard/account/tokens; it starts with <code>sbp_</code>.
              Stored encrypted on the server; never shown to the app or chat.
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            <Button
              variant="outline"
              onClick={test}
              disabled={!projectUrl || !anonKey || busy !== null}
            >
              {busy === "test" && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Test connection
            </Button>
            <Button
              onClick={save}
              disabled={!projectUrl || !anonKey || !pat || busy !== null}
            >
              {busy === "save" && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Save connection
            </Button>
          </div>

          {testedRef && (
            <p className="flex items-center gap-2 text-sm text-emerald-500">
              <CheckCircle2 className="h-4 w-4" /> Project {testedRef} is reachable.
            </p>
          )}

          <p className="flex items-start gap-2 text-xs text-muted-foreground">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0" />
            The PAT is encrypted with AES-GCM. Revoke it in Supabase at any time;
            the connection stays listed but provisioning stops.
          </p>
        </Card>

        <div className="space-y-3">
          <h2 className="font-medium">Connected projects</h2>
          {loadingList ? (
            <p className="text-sm text-muted-foreground">Loadingâ€¦</p>
          ) : connections.length === 0 ? (
            <p className="text-sm text-muted-foreground">No Supabase project connected yet.</p>
          ) : (
            connections.map((connection) => (
              <Card key={connection.id} className="p-4 flex items-center gap-3">
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium">{connection.project_ref}</p>
                  <p className="truncate text-xs text-muted-foreground">{connection.project_url}</p>
                </div>
                <Badge variant={connection.status === "active" ? "default" : "secondary"}>
                  {connection.status}
                </Badge>
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label="Remove connection"
                  onClick={() => remove(connection.id)}
                >
                  <Trash2 className="h-4 w-4" />
                </Button>
              </Card>
            ))
          )}
        </div>
      </div>
    </div>
  );
};

export default SupabaseConnector;

