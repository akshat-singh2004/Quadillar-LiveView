'use client';

import React, { createContext, useContext, useEffect, useState, ReactNode } from 'react';

export type RoleId = any;
export type ProjectTier = any;

export interface ProjectContextData {
  id: string;
  project_id: string;
  project_name: string;
  tier?: any;
  [key: string]: any;
}

export interface RoleContextType {
  role: any;
  setRole: (role: any) => void;
  roleId: any;
  setRoleId: (roleId: any) => void;
  activeRole?: any;
  setActiveRole?: (role: any) => void;
  project: ProjectContextData;
  setProject: (project: any) => void;
  activeProject?: ProjectContextData;
  setActiveProject?: (project: any) => void;
  tier?: any;
  [key: string]: any;
}

const ACTIVE_PROJECT_COOKIE = 'quadillar_active_project';
const PROJECT_CHANGE_EVENT = 'quadillar:project-changed';

const DEFAULT_ROLE = {
  id: 'PMC_LEAD',
  label: 'PMC Lead / Superintending Engineer',
  category: 'ENGINEERING',
};

const DEFAULT_PROJECT: ProjectContextData = {
  id: 'GOMTI-NAGAR-PH1-FITOUT',
  project_id: 'GOMTI-NAGAR-PH1-FITOUT',
  project_name: 'Quadillar Live Site 01',
  tier: 'COMMERCIAL',
};

export const ROLES = [
  { id: 'PMC_LEAD', label: 'PMC Lead / Superintending Engineer', category: 'ENGINEERING' },
  { id: 'PRINCIPAL_ARCHITECT', label: 'Architect of Record', category: 'DESIGN' },
  { id: 'QA_QC_ENGINEER', label: 'Quality Assurance Lead', category: 'QUALITY' },
  { id: 'QS_BILLING', label: 'Quantity Surveyor / Auditor', category: 'FINANCE' },
  { id: 'CLIENT_EXECUTIVE', label: 'Client / Asset Owner', category: 'GOVERNANCE' },
  { id: 'SITE_ENGINEER', label: 'Site Superintendent', category: 'OPERATIONS' },
];

const RoleContext = createContext<RoleContextType | undefined>(undefined);

export function RoleProvider({ children }: { children: ReactNode }) {
  const [role, setRoleState] = useState<any>(DEFAULT_ROLE);
  const [project, setProjectState] = useState<ProjectContextData>(DEFAULT_PROJECT);

  useEffect(() => {
    if (typeof document !== 'undefined') {
      const m = document.cookie.match(
        new RegExp(`(?:^|; )${ACTIVE_PROJECT_COOKIE}=([^;]+)`)
      );
      if (m?.[1]) {
        const pid = decodeURIComponent(m[1]);
        setProjectState((prev) => ({
          ...prev,
          id: pid,
          project_id: pid,
        }));
      }
    }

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
    return () => window.removeEventListener(PROJECT_CHANGE_EVENT, onProjectChanged);
  }, []);

  const setProject = (next: any) => {
    if (!next) return;
    const pid = next.project_id || next.id || DEFAULT_PROJECT.project_id;
    const pname = next.project_name || next.name || DEFAULT_PROJECT.project_name;
    setProjectState({
      ...DEFAULT_PROJECT,
      ...next,
      id: pid,
      project_id: pid,
      project_name: pname,
    });
    if (typeof document !== 'undefined') {
      document.cookie = `${ACTIVE_PROJECT_COOKIE}=${encodeURIComponent(
        pid
      )}; path=/; max-age=2592000; SameSite=Lax`;
    }
  };

  const setRole = (r: any) => {
    if (typeof r === 'string') {
      const match = ROLES.find((item) => item.id === r);
      setRoleState(match || { id: r, label: r, category: 'GENERAL' });
    } else {
      setRoleState(r);
    }
  };

  const setRoleId = (id: any) => setRole(id);

  return (
    <RoleContext.Provider
      value={{
        role,
        setRole,
        roleId: role.id,
        setRoleId,
        activeRole: role,
        setActiveRole: setRole,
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
      project: DEFAULT_PROJECT,
      setProject: () => {},
      activeProject: DEFAULT_PROJECT,
      setActiveProject: () => {},
      tier: 'COMMERCIAL',
    };
  }
  return context;
}

export const useRole = useActiveRole;
