import { ROLE } from '../../../core/constants/app-roles.constants';

/** Lets a person change the numbering of the books (the API decides; here it only shows the button). */
export const RESEARCH_PROJECTS_NUMBERING = 'research_projects.numbering';

interface SessionUser {
  role?: { value?: string } | null;
  permissions?: string[];
}

/** The permission counts, and the administrator always: a session opened before the permission existed does not carry it. */
export function canSetNumbering(user: SessionUser | null | undefined): boolean {
  return user?.role?.value === ROLE.admin || (user?.permissions?.includes(RESEARCH_PROJECTS_NUMBERING) ?? false);
}
