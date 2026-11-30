import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";

/** A project is native when it has an AppSpec row. */
export function useIsNativeProject(projectId: string): boolean {
  const [isNative, setIsNative] = useState(false);

  useEffect(() => {
    let cancelled = false;
    supabase
      .from("app_specs")
      .select("id")
      .eq("project_id", projectId)
      .maybeSingle()
      .then(({ data }) => {
        if (!cancelled) setIsNative(Boolean(data));
      });
    return () => {
      cancelled = true;
    };
  }, [projectId]);

  return isNative;
}
