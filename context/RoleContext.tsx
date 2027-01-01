'use client';

import { isSandboxMode } from "@/lib/sandbox/mode";
import React, { createContext, useContext, useEffect, useState, ReactNode } from 'react';
import {
  PILOT_ROLE_POLICIES,
  getRolePolicy,
  mapAuthAppRoleToPilotRole,
  type PilotRolePolicy,
} from '@/lib/rbac/pilotRoles';

export type RoleId = any;
export type ProjectTier = any;

export interface ProjectContextData {
  id: string;
  project_id: string;
  project_name: string;
  tier?: any;
  [key: string]: any;
}

export interface AuthSessionUser {
  id: string;
  email: string | null;
  appRole: string | null;
}

export interface RoleContextType {
  role: any;
  setRole: (role: any) => void;
  roleId: any;
  setRoleId: (roleId: any) => void;
  activeRole?: any;
  setActiveRole?: (role: any) => void;
  rolePolicy: PilotRolePolicy;
  authUser: AuthSessionUser | null;
  canPreviewRoles: boolean;
  signOut: () => Promise<void>;
  project: ProjectContextData;
  setProject: (project: any) => void;
  activeProject?: ProjectContextData;
  setActiveProject?: (project: any) => void;
  tier?: any;
  [key: string]: any;
}

const PROJECT_CHANGE_EVENT = 'quadillar:project-changed';

export const ROLES = Object.values(PILOT_ROLE_POLICIES).map((p) => ({
  id: p.id,
  label: p.label,
  shortLabel: p.shortLabel,
  category: p.category,
}));

const DEFAULT_ROLE = ROLES[0];

const EMPTY_PROJECT: ProjectContextData = {
  id: '',
  project_id: '',
  project_name: 'Active Workspace',
  tier: 'COMMERCIAL',
};

const RoleContext = createContext<RoleContextType | undefined>(undefined);

export function RoleProvider({ children }: { children: ReactNode }) {
  const [role, setRoleState] = useState<any>(DEFAULT_ROLE);
  const [project, setProjectState] = useState<ProjectContextData>(EMPTY_PROJECT);
  const [authUser, setAuthUser] = useState<AuthSessionUser | null>(null);

  // Zero client-side role spoofing in PROD; sandbox showcase allows live 6-perspective preview
  const canPreviewRoles = isSandboxMode();

  useEffect(() => {
    let active = true;
    const hydrateFromV3Session = async () => {
      if (isSandboxMode()) {
        setProjectState({
          id: "QCT-HQ-01",
          project_id: "QCT-HQ-01",
          project_name: "Quadillar ConTech Headquarters",
          tier: "COMMERCIAL",
        });
        if (typeof window !== "undefined") {
          const params = new URLSearchParams(window.location.search);
          const requested = params.get("role") || window.sessionStorage.getItem("quadillar:sandbox-role");
          if (requested) {
            const mappedId = mapAuthAppRoleToPilotRole(requested);
            const match = ROLES.find((r) => r.id === mappedId || r.id === requested.toUpperCase());
            if (match) setRoleState(match);
          }
        }
        return;
      }
      try {
        const [accRes, govRes] = await Promise.all([
          fetch('/api/v2/account', { cache: 'no-store' }),
          fetch('/api/v2/governance', { cache: 'no-store' }),
        ]);
        if (!active) return;

        if (accRes.ok) {
          const acc = await accRes.json();
          if (acc?.authenticated && acc?.account) {
            setAuthUser({
              id: acc.account.userId,
              email: acc.account.email,
              appRole: acc.account.mappedRole,
            });
          }
        }

        if (govRes.ok) {
          const gov = await govRes.json();
          if (gov?.authenticated && gov?.project) {
            setProjectState({
              id: gov.project.project_id,
              project_id: gov.project.project_id,
              project_name: gov.project.project_name,
              tier: gov.project.scale_tier || 'COMMERCIAL',
            });
          }
          if (gov?.viewer?.role) {
            const mappedId = mapAuthAppRoleToPilotRole(String(gov.viewer.role));
            const match = ROLES.find((r) => r.id === mappedId);
            if (match) setRoleState(match);
          }
        }
      } catch {
        // Keep clean empty defaults on transient network error
      }
    };

    void hydrateFromV3Session();

    const onProjectChanged = (ev: Event) => {
      const detail = (ev as CustomEvent).detail || {};
      if (!detail.projectId) return;
      setProjectState((prev) => ({
        ...prev,
        id: detail.projectId,
        project_id: detail.projectId,
        project_name: detail.projectName || prev.project_name,
      }));
    };

    window.addEventListener(PROJECT_CHANGE_EVENT, onProjectChanged);
    return () => {
      active = false;
      window.removeEventListener(PROJECT_CHANGE_EVENT, onProjectChanged);
    };
  }, []);

  const setProject = (next: any) => {
    if (!next) return;
    const pid = next.project_id || next.id || '';
    const pname = next.project_name || next.name || 'Active Workspace';
    setProjectState({
      ...EMPTY_PROJECT,
      ...next,
      id: pid,
      project_id: pid,
      project_name: pname,
    });
  };

  const setRole = (nextRole: any) => {
    if (!isSandboxMode()) {
      // Role is cryptographically locked to the verified server cookie in production
      return;
    }
    const rawId = typeof nextRole === "string" ? nextRole : nextRole?.id;
    if (!rawId) return;
    const mappedId = mapAuthAppRoleToPilotRole(String(rawId));
    const match = ROLES.find((r) => r.id === String(rawId).toUpperCase() || r.id === mappedId);
    if (match) {
      setRoleState(match);
      if (typeof window !== "undefined") {
        window.sessionStorage.setItem("quadillar:sandbox-role", match.id);
      }
    }
  };

  const setRoleId = (id: any) => setRole(id);

  const signOut = async () => {
    await fetch('/api/v2/account', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'LOGOUT' }),
    }).catch(() => {});
    setAuthUser(null);
    if (typeof window !== 'undefined') {
      window.location.href = '/login';
    }
  };

  const rolePolicy = getRolePolicy(role?.id);

  return (
    <RoleContext.Provider
      value={{
        role,
        setRole,
        roleId: role.id,
        setRoleId,
        activeRole: role,
        setActiveRole: setRole,
        rolePolicy,
        authUser,
        canPreviewRoles,
        signOut,
        project,
        setProject,
        activeProject: project,
        setActiveProject: setProject,
        tier: project.tier || 'COMMERCIAL',
      }}
    >
      {children}
    </RoleContext.Provider>
  );
}

export function useActiveRole(): RoleContextType {
  const context = useContext(RoleContext);
  if (!context) {
    return {
      role: DEFAULT_ROLE,
      setRole: () => {},
      roleId: DEFAULT_ROLE.id,
      setRoleId: () => {},
      activeRole: DEFAULT_ROLE,
      setActiveRole: () => {},
      rolePolicy: getRolePolicy(DEFAULT_ROLE.id),
      authUser: null,
      canPreviewRoles: false,
      signOut: async () => {},
      project: EMPTY_PROJECT,
      setProject: () => {},
      activeProject: EMPTY_PROJECT,
      setActiveProject: () => {},
      tier: 'COMMERCIAL',
    };
  }
  return context;
}

export const useRole = useActiveRole;
