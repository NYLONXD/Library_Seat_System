import { type ReactNode, useCallback, useEffect, useState } from 'react';
import { STAFF_ID, STUDENT_ID } from '../brand/names.ts';
import { createApi } from '../lib/api.ts';
import { ConnectionProvider } from '../lib/connection.tsx';
import type { User } from '../lib/types.ts';
import { useAction } from '../lib/use-action.ts';
import { Button } from './Button.tsx';
import { FormPage } from './FormPage.tsx';
import { Problem } from './Problem.tsx';

type Audience = 'student' | 'staff';
interface Account {
  token: string;
  user: User;
}

const TEXT = {
  student: { title: 'Sign in to see your seat', username: STUDENT_ID, wrong: 'This is not a student account.' },
  staff: { title: 'Sign in to the staff panel', username: STAFF_ID, wrong: 'This is not a staff account.' },
};

const storageKey = (audience: Audience) => `library.${audience}`;

function readAccount(audience: Audience): Account | null {
  try {
    return JSON.parse(localStorage.getItem(storageKey(audience)) ?? 'null') as Account | null;
  } catch {
    return null;
  }
}

/** Shows the sign-in form until the right kind of user has signed in, then `children`. */
export function SignedIn({
  audience,
  children,
}: {
  audience: Audience;
  children: (user: User, signOut: () => void) => ReactNode;
}) {
  const [account, setAccount] = useState(() => readAccount(audience));

  const signOut = useCallback(() => {
    localStorage.removeItem(storageKey(audience));
    setAccount(null);
  }, [audience]);

  if (!account) {
    return (
      <SignIn
        audience={audience}
        onSignedIn={(signedIn) => {
          localStorage.setItem(storageKey(audience), JSON.stringify(signedIn));
          setAccount(signedIn);
        }}
      />
    );
  }
  return (
    <ConnectionProvider key={account.token} token={account.token} onSignedOut={signOut}>
      {children(account.user, signOut)}
    </ConnectionProvider>
  );
}

const api = createApi();

function SignIn({ audience, onSignedIn }: { audience: Audience; onSignedIn: (account: Account) => void }) {
  const text = TEXT[audience];
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const isDemo = useIsDemo();
  const { run, busy, error } = useAction(async () => {
    const account = await api.post<Account>('/auth/login', { username, password });
    if ((account.user.role === 'student') !== (audience === 'student')) throw new Error(text.wrong);
    onSignedIn(account);
  });
  const field = 'min-h-12 w-full rounded-md border-2 border-ink bg-paper px-3 text-lg';

  return (
    <FormPage title={text.title} onSubmit={() => void run()}>
      {isDemo && (
        <p className="rounded-md bg-hold px-3 py-2 font-semibold">
          This is a demo with its own accounts. Do not type your university password here.
        </p>
      )}
      <label className="grid gap-1.5 font-semibold">
        {text.username}
        <input
          required
          autoComplete="username"
          autoCapitalize="characters"
          className={field}
          value={username}
          onChange={(event) => setUsername(event.target.value)}
        />
      </label>
      <label className="grid gap-1.5 font-semibold">
        Password
        <input
          required
          type="password"
          autoComplete="current-password"
          className={field}
          value={password}
          onChange={(event) => setPassword(event.target.value)}
        />
      </label>
      <Problem>{error}</Problem>
      <Button type="submit" busy={busy} className="min-h-12 text-lg">
        Sign in
      </Button>
    </FormPage>
  );
}

/** The page looks like the university's, so it has to say when the accounts are only made up. */
function useIsDemo(): boolean {
  const [isDemo, setIsDemo] = useState(false);
  useEffect(() => {
    api.get<{ isDemo: boolean }>('/auth/accounts').then(
      (accounts) => setIsDemo(accounts.isDemo),
      () => {}, // signing in then says what is wrong
    );
  }, []);
  return isDemo;
}
