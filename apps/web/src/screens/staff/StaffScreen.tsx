import { NavLink, Route, Routes } from 'react-router';
import { Logo } from '../../brand/Logo.tsx';
import { SignedIn } from '../../components/SignedIn.tsx';
import { useIsLive } from '../../lib/connection.tsx';
import type { User } from '../../lib/types.ts';
import { useTitle } from '../../lib/use-title.ts';
import { SeatsPage } from './SeatsPage.tsx';
import { SettingsPage } from './SettingsPage.tsx';

export function StaffScreen() {
  useTitle('Staff panel');
  return <SignedIn audience="staff">{(user, signOut) => <StaffPanel user={user} onSignOut={signOut} />}</SignedIn>;
}

function StaffPanel({ user, onSignOut }: { user: User; onSignOut: () => void }) {
  const isLive = useIsLive();
  const link = 'inline-flex min-h-11 items-center decoration-2 underline-offset-6 hover:underline';
  const page = `${link} font-semibold aria-[current=page]:underline`;
  return (
    <div className="min-h-dvh">
      <header>
        <Logo className="px-6 py-3 text-[min(0.875rem,3.5vw)]" />
        <div className="flex flex-wrap items-center gap-x-8 bg-brand px-6 text-paper">
          <nav aria-label="Staff panel" className="flex gap-x-8">
            <NavLink end to="/staff" className={page}>
              Seat map
            </NavLink>
            {user.role === 'admin' && (
              <NavLink to="/staff/settings" className={page}>
                Settings
              </NavLink>
            )}
          </nav>
          <p role="status" className="font-semibold text-hold">
            {!isLive && 'Not up to date. Reconnecting…'}
          </p>
          <p className="ml-auto">{user.name}</p>
          <button type="button" onClick={onSignOut} className={link}>
            Sign out
          </button>
        </div>
      </header>
      <Routes>
        <Route index element={<SeatsPage />} />
        <Route path="settings" element={<SettingsPage />} />
      </Routes>
    </div>
  );
}
