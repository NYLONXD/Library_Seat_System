import type { ComponentProps } from 'react';

const LOOKS = {
  solid: 'bg-brand text-paper hover:bg-brand/85',
  outline: 'border-2 border-brand text-brand hover:bg-steel',
  danger: 'bg-alert text-paper hover:bg-alert/85',
  onCloth: 'bg-paper text-ink hover:bg-paper/85',
};

export function Button({
  look = 'solid',
  busy = false,
  className = '',
  disabled,
  ...rest
}: ComponentProps<'button'> & { look?: keyof typeof LOOKS; busy?: boolean }) {
  return (
    <button
      type="button"
      disabled={disabled || busy}
      aria-busy={busy}
      className={`min-h-11 rounded-md px-4 py-2 font-bold disabled:opacity-60 ${LOOKS[look]} ${className}`}
      {...rest}
    />
  );
}
