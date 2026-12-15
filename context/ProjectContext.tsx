"use client";

import React, {
  createContext,
  useContext,
  useCallback,
  useEffect,
  useMemo,
  useState,
} from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/app/lib/supabase";
import { isSandboxMode } from "@/lib/sandbox/mode";
import { SANDBOX_PROJECT_META } from "@/lib/sandbox/referenceProject";
import {
  PORTFOLIO_10_PROJECTS,
  PortfolioProjectNode,
} from "@/lib/agents/portfolioSentinelMesh";

export const CANONICAL_DEFAULT_PROJECT_ID = "";
export const ACTIVE_PROJECT_COOKIE = "quadillar_active_project";
export const PROJECT_CHANGE_EVENT = "quadillar:project-changed";

const BASE_TEMPLATE: PortfolioProjectNode = PORTFOLIO_10_PROJECTS[0];

const SANDBOX_NODE: PortfolioProjectNode = {
  ...BASE_TEMPLATE,
  projectId: SANDBOX_PROJECT_META.projectId,
  code: SANDBOX_PROJECT_META.code,
  name: SANDBOX_PROJECT_META.name,
  contractValueCr: SANDBOX_PROJECT_META.contractValueCr,
};

const PRIMARY_PROJECT: PortfolioProjectNode = isSandboxMode()
  ? SANDBOX_NODE
  : {
      ...BASE_TEMPLATE,
      projectId: CANONICAL_DEFAULT_PROJECT_ID,
      code: "SITE-01",
      name: "Active Project",
    };

function readProjectCookie(): string | null {
  if (typeof document === "undefined") return null;
  const match = document.cookie.match(
    new RegExp(`(?:^|; )${ACTIVE_PROJECT_COOKIE}=([^;]+)`)
  );
  return match ? decodeURIComponent(match[1]) : null;
}

function writeProjectCookie(projectId: string) {
  if (typeof document === "undefined") return;
  document.cookie = `${ACTIVE_PROJECT_COOKIE}=${encodeURIComponent(
    projectId
  )}; path=/; max-age=2592000; SameSite=Lax`;
}

interface ProjectContextValue {
  activeProjectId: string;
  activeProject: PortfolioProjectNode;
  allProjects: PortfolioProjectNode[];
  selectProject: (projectId: string) => void;
  registerProject: (node: PortfolioProjectNode) => void;
}

const ProjectContext = createContext<ProjectContextValue>({
  activeProjectId: PRIMARY_PROJECT.projectId,
  activeProject: PRIMARY_PROJECT,
  allProjects: [PRIMARY_PROJECT],
  selectProject: () => {},
  registerProject: () => {},
});

export function ProjectProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const [allProjects, setAllProjects] = useState<PortfolioProjectNode[]>([
    PRIMARY_PROJECT,
  ]);
  const [activeProjectId, setActiveProjectId] = useState<string>(
    CANONICAL_DEFAULT_PROJECT_ID
  );

  // Hydrate active project from cookie and live Supabase projects table
  useEffect(() => {
    if (isSandboxMode()) {
      setAllProjects([SANDBOX_NODE]);
      setActiveProjectId(SANDBOX_NODE.projectId);
      return;
    }
    const cookieId = readProjectCookie();
    if (cookieId) {
      setActiveProjectId(cookieId);
    } else {
      writeProjectCookie(CANONICAL_DEFAULT_PROJECT_ID);
    }

    let cancelled = false;
    (async () => {
      try {
        const { data } = await (supabase as any)
          .from("projects")
          .select("project_id, project_code, project_name, contract_value")
          .limit(20);

        if (cancelled || !Array.isArray(data) || data.length === 0) return;

        const mapped: PortfolioProjectNode[] = data
          .filter((row: any) => Boolean(row?.project_id))
          .map((row: any, idx: number) => {
            const template =
              PORTFOLIO_10_PROJECTS.find(
                (p) =>
                  p.projectId.toLowerCase() ===
                  String(row.project_id).toLowerCase()
              ) ||
              PORTFOLIO_10_PROJECTS[idx % PORTFOLIO_10_PROJECTS.length] ||
              BASE_TEMPLATE;

            const contractCr =
              row.contract_value && Number(row.contract_value) > 0
                ? Number((Number(row.contract_value) / 10000000).toFixed(2))
                : template.contractValueCr;

            return {
              ...template,
              projectId: String(row.project_id),
              code: String(row.project_code || template.code),
              name: String(row.project_name || template.name),
              contractValueCr: contractCr,
            };
          });

        // Pin canonical default project first
        mapped.sort((a, b) => {
          if (a.projectId === CANONICAL_DEFAULT_PROJECT_ID) return -1;
          if (b.projectId === CANONICAL_DEFAULT_PROJECT_ID) return 1;
          return a.name.localeCompare(b.name);
        });

        if (mapped.length > 0) {
          setAllProjects(mapped);
          const preferredId = cookieId || CANONICAL_DEFAULT_PROJECT_ID;
          const match = mapped.find((p) => p.projectId === preferredId);
          const resolved = match || mapped[0];
          setActiveProjectId(resolved.projectId);
          writeProjectCookie(resolved.projectId);

          if (typeof window !== "undefined") {
            window.dispatchEvent(
              new CustomEvent(PROJECT_CHANGE_EVENT, {
                detail: {
                  projectId: resolved.projectId,
                  projectName: resolved.name,
                  projectCode: resolved.code,
                },
              })
            );
          }
        }
      } catch {
        // Retain canonical default project if offline
      }
    })();

    return () => {
      cancelled = true;
    };
  }, []);

  const selectProject = useCallback(
    (nextId: string) => {
      const cleaned = (nextId || "").trim();
      if (!cleaned) return;

      const target =
        allProjects.find((p) => p.projectId === cleaned) || {
          ...PRIMARY_PROJECT,
          projectId: cleaned,
          name: cleaned,
        };

      setActiveProjectId(target.projectId);
      writeProjectCookie(target.projectId);

      if (typeof window !== "undefined") {
        window.dispatchEvent(
          new CustomEvent(PROJECT_CHANGE_EVENT, {
            detail: {
              projectId: target.projectId,
              projectName: target.name,
              projectCode: target.code,
            },
          })
        );
      }
      router.refresh();
    },
    [allProjects, router]
  );

  const registerProject = useCallback((node: PortfolioProjectNode) => {
    setAllProjects((prev) =>
      prev.some((p) => p.projectId === node.projectId) ? prev : [...prev, node]
    );
  }, []);

  const activeProject = useMemo(
    () =>
      allProjects.find((p) => p.projectId === activeProjectId) ||
      PRIMARY_PROJECT,
    [allProjects, activeProjectId]
  );

  return (
    <ProjectContext.Provider
      value={{
        activeProjectId: activeProject.projectId,
        activeProject,
        allProjects,
        selectProject,
        registerProject,
      }}
    >
      {children}
    </ProjectContext.Provider>
  );
}

export function useActiveProject() {
  return useContext(ProjectContext);
}

export function useProject() {
  return useContext(ProjectContext);
}
