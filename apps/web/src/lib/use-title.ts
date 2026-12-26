import { useEffect } from 'react';
import { LIBRARY } from '../brand/names.ts';

export function useTitle(title: string): void {
  useEffect(() => {
    document.title = `${title} | ${LIBRARY.join(' ')}`;
  }, [title]);
}
