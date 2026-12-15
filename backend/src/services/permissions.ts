import type { AuthUser, Row } from '../types';

export const ROLES = ['admin', 'manager', 'employee'] as const;

export function isAdmin(user: AuthUser): boolean {
  return user.role === 'admin';
}

export function canManageOrg(user: AuthUser): boolean {
  return user.role !== 'employee';
}

export function sameOrg(user: AuthUser, record: Row | undefined): boolean {
  return Boolean(record) && record!.org_id === user.orgId;
}

export function documentVisibleTo(user: AuthUser, document: Row): boolean {
  if (document.org_id !== user.orgId) return false;
  switch (document.visibility) {
    case 'org':
      return true;
    case 'private':
      return document.owner_id === user.id;
    case 'managers':
      return canManageOrg(user);
    default:
      throw new Error(`Unsupported document visibility: ${document.visibility}`);
  }
}
