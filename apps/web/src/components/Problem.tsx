/** Something went wrong. Always says what, in words the reader can act on. */
export function Problem({ children, className = '' }: { children?: string; className?: string }) {
  if (!children) return null;
  return (
    <p role="alert" className={`rounded-md border-2 border-alert bg-paper px-3 py-2 font-semibold text-alert ${className}`}>
      {children}
    </p>
  );
}
