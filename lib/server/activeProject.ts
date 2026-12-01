import { cookies } from "next/headers";
import { createClient } from "@/lib/supabase/server";

export const CANONICAL_DEFAULT_PROJECT_ID = "GOMTI-NAGAR-PH1-FITOUT";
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
      projectCode: data.project_code || "GOMTI-PH1",
      projectName: data.project_name || "Quadillar Live Site 01",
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
    projectCode: fallback?.project_code || "GOMTI-PH1",
    projectName: fallback?.project_name || "Quadillar Live Site 01",
    contractValue: fallback?.contract_value != null ? Number(fallback.contract_value) : 0,
  };
}
