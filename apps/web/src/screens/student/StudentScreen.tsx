import { SignedIn } from '../../components/SignedIn.tsx';
import { useOfflineStart } from '../../lib/use-offline-start.ts';
import { useTitle } from '../../lib/use-title.ts';
import { StudentHome } from './StudentHome.tsx';

export function StudentScreen() {
  useTitle('My seat');
  useOfflineStart();
  return <SignedIn audience="student">{(user, signOut) => <StudentHome user={user} onSignOut={signOut} />}</SignedIn>;
}
