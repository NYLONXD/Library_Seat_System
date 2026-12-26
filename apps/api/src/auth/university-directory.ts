export type Role = 'student' | 'staff' | 'admin';

export interface UniversityUser {
  /** The roll number of a student, or the employee ID of a member of staff. */
  username: string;
  name: string;
  role: Role;
}

/**
 * The university's own accounts. Staff live in its staff_users table, so this system keeps
 * no staff accounts and no passwords.
 *
 * To connect it, extend this class (query staff_users, call a login API, LDAP, ...) and
 * return the new class from `chooseDirectory` in auth.module.ts. Nothing else changes.
 */
export abstract class UniversityDirectory {
  /** True if the accounts are made up. The sign-in page then asks people not to type a real password. */
  readonly isDemo: boolean = false;

  /** Returns the user if the password is right, or null. */
  abstract verify(username: string, password: string): Promise<UniversityUser | null>;
}
