import { useParams } from 'react-router';
import { ConnectionProvider } from '../../lib/connection.tsx';
import { useTitle } from '../../lib/use-title.ts';
import { LevelDisplay } from './LevelDisplay.tsx';

export function DisplayScreen() {
  const level = Number(useParams().level);
  useTitle(`Level ${level}`);
  return (
    <ConnectionProvider>
      <LevelDisplay level={level} />
    </ConnectionProvider>
  );
}
