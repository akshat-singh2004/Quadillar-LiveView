import { cookies } from "next/headers";
import { createClient } from "@/lib/supabase/server";

export const CANONICAL_DEFAULT_PROJECT_ID = "scale-model-01";
export const ACTIVE_PROJECT_COOKIE = "quadillar_active_project";

export interface ResolvedActiveProject {
  projectId: string;
  projectCode: string;
  projectName: string;
  contractValue: number;
}

export async function resolveActiveProjectServer(): Promise<ResolvedActiveProject> {
  const cookieStore = await cookies();
  const requestedId =
    cookieStore.get(ACTIVE_PROJECT_COOKIE)?.value?.trim() ||
    CANONICAL_DEFAULT_PROJECT_ID;

  const supabase = await createClient();
  const { data } = await supabase
    .from("projects")
    .select("project_id, project_code, project_name, contract_value")
    .eq("project_id", requestedId)
    .maybeSingle();

  if (data?.project_id) {
    return {
      projectId: data.project_id,
      projectCode: data.project_code || "SCALE-01",
      projectName: data.project_name || "Physical Scale Model — Live Bench",
      contractValue: data.contract_value != null ? Number(data.contract_value) : 0,
    };
  }

  const { data: fallback } = await supabase
    .from("projects")
    .select("project_id, project_code, project_name, contract_value")
    .eq("project_id", CANONICAL_DEFAULT_PROJECT_ID)
    .maybeSingle();

  return {
    projectId: fallback?.project_id || CANONICAL_DEFAULT_PROJECT_ID,
    projectCode: fallback?.project_code || "SCALE-01",
    projectName: fallback?.project_name || "Physical Scale Model — Live Bench",
    contractValue: fallback?.contract_value != null ? Number(fallback.contract_value) : 0,
  };
}
