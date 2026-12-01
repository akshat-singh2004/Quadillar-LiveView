'use client';

import React, { createContext, useContext, useEffect, useState, ReactNode } from 'react';
import { supabase } from '@/lib/supabaseClient';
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

const ACTIVE_PROJECT_COOKIE = 'quadillar_active_project';
const ACTIVE_ROLE_COOKIE = 'quadillar_active_role';
const PROJECT_CHANGE_EVENT = 'quadillar:project-changed';

export const ROLES = Object.values(PILOT_ROLE_POLICIES).map((p) => ({
  id: p.id,
  label: p.label,
  shortLabel: p.shortLabel,
  category: p.category,
}));

const DEFAULT_ROLE = ROLES[0];

const DEFAULT_PROJECT: ProjectContextData = {
  id: 'GOMTI-NAGAR-PH1-FITOUT',
  project_id: 'GOMTI-NAGAR-PH1-FITOUT',
  project_name: 'Quadillar Live Site 01',
  tier: 'COMMERCIAL',
};

function readCookie(name: string): string | null {
  if (typeof document === 'undefined') return null;
  const m = document.cookie.match(new RegExp(`(?:^|; )${name}=([^;]+)`));
  return m?.[1] ? decodeURIComponent(m[1]) : null;
}

function writeCookie(name: string, value: string) {
  if (typeof document === 'undefined') return;
  document.cookie = `${name}=${encodeURIComponent(value)}; path=/; max-age=2592000; SameSite=Lax`;
}

const RoleContext = createContext<RoleContextType | undefined>(undefined);

export function RoleProvider({ children }: { children: ReactNode }) {
  const [role, setRoleState] = useState<any>(DEFAULT_ROLE);
  const [project, setProjectState] = useState<ProjectContextData>(DEFAULT_PROJECT);
  const [authUser, setAuthUser] = useState<AuthSessionUser | null>(null);

  const canPreviewRoles =
    !authUser || String(authUser.appRole || '').toUpperCase() === 'DIRECTOR';

  useEffect(() => {
    const cookiePid = readCookie(ACTIVE_PROJECT_COOKIE);
    if (cookiePid) {
      setProjectState((prev) => ({ ...prev, id: cookiePid, project_id: cookiePid }));
    }

    const cookieRole = readCookie(ACTIVE_ROLE_COOKIE);
    if (cookieRole) {
      const match = ROLES.find((r) => r.id === cookieRole);
      if (match) setRoleState(match);
    }

    const syncAuthUser = async () => {
      try {
        const { data } = await supabase.auth.getUser();
        const u = data?.user;
        if (!u) {
          setAuthUser(null);
          return;
        }
        const appRole = String((u.app_metadata as any)?.role || '').toUpperCase() || null;
        setAuthUser({ id: u.id, email: u.email ?? null, appRole });

        // Lock non-DIRECTOR authenticated users to their server-assigned role
        if (appRole && appRole !== 'DIRECTOR') {
          const lockedId = mapAuthAppRoleToPilotRole(appRole);
          const match = ROLES.find((r) => r.id === lockedId);
          if (match) setRoleState(match);
        }
      } catch {
        setAuthUser(null);
      }
    };

    void syncAuthUser();

    const { data: sub } = supabase.auth.onAuthStateChange(() => {
      void syncAuthUser();
    });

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
      sub.subscription.unsubscribe();
      window.removeEventListener(PROJECT_CHANGE_EVENT, onProjectChanged);
    };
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
    writeCookie(ACTIVE_PROJECT_COOKIE, pid);
  };

  const setRole = (r: any) => {
    if (!canPreviewRoles) return;
    const nextId = typeof r === 'string' ? r : r?.id;
    const match = ROLES.find((item) => item.id === nextId);
    const resolved = match || (typeof r === 'string' ? { id: r, label: r, shortLabel: r, category: 'GENERAL' } : r);
    setRoleState(resolved);
    if (resolved?.id) writeCookie(ACTIVE_ROLE_COOKIE, resolved.id);
  };

  const setRoleId = (id: any) => setRole(id);

  const signOut = async () => {
    await supabase.auth.signOut();
    setAuthUser(null);
    if (typeof window !== 'undefined') {
      window.location.href = '/auth';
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
      canPreviewRoles: true,
      signOut: async () => {},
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
