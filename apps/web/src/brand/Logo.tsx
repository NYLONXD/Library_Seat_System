import logo from './logo.webp';
import { INSTITUTE, LIBRARY } from './names.ts';

/** The university's logo and the library's name, on the same two lines. It grows with the text size around it. */
export function Logo({ className = '' }: { className?: string }) {
  return (
    <p className={`flex items-baseline-last gap-[1.2em] ${className}`}>
      <img src={logo} alt={INSTITUTE} width={1966} height={258} className="h-[1.98em] w-auto" />
      <span className="leading-[1.19] font-semibold whitespace-nowrap text-brand">
        {LIBRARY.map((line) => (
          <span key={line} className="block">
            {line}
          </span>
        ))}
      </span>
    </p>
  );
}
