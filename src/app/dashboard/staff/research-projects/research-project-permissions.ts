import { ROLE } from '../../../core/constants/app-roles.constants';
import { HeadshipKey } from '../../../services/research-projects.service';

/** Lets a person change the numbering of the books (the API decides; here it only shows the button). */
export const RESEARCH_PROJECTS_NUMBERING = 'research_projects.numbering';

/** Lets a person register inscriptions in the book. */
export const RESEARCH_PROJECTS_MANAGE = 'research_projects.manage';

interface SessionUser {
  role?: { value?: string } | null;
  permissions?: string[];
}

/** The same rule as the guard of the book: the permissions of the session decide; without them, the role. */
export function canManageInscriptions(user: SessionUser | null | undefined): boolean {
  return Array.isArray(user?.permissions) ? user.permissions.includes(RESEARCH_PROJECTS_MANAGE) : user?.role?.value === ROLE.admin;
}

/** The headships whose book the API says this person keeps; null while it does not say it. */
export function keptHeadships(payload: unknown): HeadshipKey[] | null {
  const headships = (payload as { headships?: HeadshipKey[] } | null)?.headships;

  return Array.isArray(headships) ? headships : null;
}

/** The permission counts, and the administrator always: a session opened before the permission existed does not carry it. */
export function canSetNumbering(user: SessionUser | null | undefined): boolean {
  return user?.role?.value === ROLE.admin || (user?.permissions?.includes(RESEARCH_PROJECTS_NUMBERING) ?? false);
}
