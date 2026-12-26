import { UniversityDirectory, type UniversityUser } from './university-directory.js';

/** Made-up accounts for trying the system out: `staff`, `admin` and every demo roll number. */
export class DemoDirectory extends UniversityDirectory {
  override readonly isDemo = true;

  constructor(private readonly password: string) {
    super();
  }

  async verify(username: string, password: string): Promise<UniversityUser | null> {
    if (password !== this.password) return null;
    if (username === 'staff') return { username, name: 'Demo Staff', role: 'staff' };
    if (username === 'admin') return { username, name: 'Demo Admin', role: 'admin' };
    return /^S\d{5}$/.test(username) ? { username, name: username, role: 'student' } : null;
  }
}
