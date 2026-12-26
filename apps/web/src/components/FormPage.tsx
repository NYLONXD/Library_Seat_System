import type { ReactNode } from 'react';
import { Logo } from '../brand/Logo.tsx';

/** A page with one form on it: the university's logo, what the form is for, and the form. */
export function FormPage({ title, onSubmit, children }: { title: string; onSubmit: () => void; children: ReactNode }) {
  return (
    <main className="grid min-h-dvh content-start bg-paper sm:content-center sm:justify-items-center sm:bg-steel sm:p-6">
      <div className="bg-paper sm:w-lg sm:overflow-hidden sm:rounded-lg">
        <Logo className="px-6 py-4 text-[min(0.875rem,3.5vw)] sm:px-8 sm:py-5 sm:text-base" />
        <h1 className="bg-brand px-6 py-8 text-3xl leading-tight font-extrabold text-balance text-paper sm:px-8">{title}</h1>
        <form
          className="grid gap-5 px-6 py-8 sm:px-8"
          onSubmit={(event) => {
            event.preventDefault();
            onSubmit();
          }}
        >
          {children}
        </form>
      </div>
    </main>
  );
}
