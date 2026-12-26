import { useCallback, useEffect, useState } from 'react';
import { Logo } from '../../brand/Logo.tsx';
import type { TapResponse } from '../../lib/types.ts';
import { describeAnswer, type Message } from './describe-answer.ts';
import { followAgent, sendTap } from './gate-client.ts';
import { IdleKiosk } from './IdleKiosk.tsx';
import { KioskMessage } from './KioskMessage.tsx';
import type { KioskConfig } from './kiosk-config.ts';
import { useCardReader } from './use-card-reader.ts';

const MESSAGE_SECONDS = 8;
const BREAK_SECONDS = 15;

export function Kiosk({ config, onForget }: { config: KioskConfig; onForget: () => void }) {
  const [message, setMessage] = useState<(Message & { id: string }) | null>(null);
  const [isBreak, setIsBreak] = useState(false);

  const show = useCallback((answer: TapResponse) => {
    // The same answer can arrive twice: as the reply to a tap, and from the agent. But a tap
    // that was stored offline may still get its real answer while the student is here.
    const id = `${answer.eventId} ${answer.outcome}`;
    setMessage((old) => (old?.id === id ? old : { ...describeAnswer(answer), id }));
  }, []);

  const tap = useCallback(
    async (cardUid: string) => {
      setIsBreak(false);
      try {
        show(await sendTap(config, isBreak ? 'break' : config.use === 'exit' ? 'exit' : 'entry', cardUid));
      } catch (error) {
        setMessage({ title: (error as Error).message, lines: [], tone: 'refused', id: crypto.getRandomValues(new Uint32Array(1)).join() });
      }
    },
    [config, isBreak, show],
  );

  useCardReader((uid) => void tap(uid));
  useEffect(() => followAgent(config, show), [config, show]);

  // Back to the start screen for the next student.
  useEffect(() => {
    if (!message) return;
    const timer = setTimeout(() => setMessage(null), MESSAGE_SECONDS * 1_000);
    return () => clearTimeout(timer);
  }, [message]);
  useEffect(() => {
    if (!isBreak) return;
    const timer = setTimeout(() => setIsBreak(false), BREAK_SECONDS * 1_000);
    return () => clearTimeout(timer);
  }, [isBreak]);

  return (
    <main className="grid min-h-dvh grid-rows-[auto_1fr]">
      <Logo className="px-[7vmin] py-[2vh] text-[min(2.7vh,3.4vw)]" />
      {/* Always present, so that screen readers announce what appears inside it. */}
      <div aria-live="assertive" className="col-start-1 row-start-2">
        {message && <KioskMessage key={message.id} message={message} />}
      </div>
      {!message && (
        <IdleKiosk
          config={config}
          isBreak={isBreak}
          onBreak={setIsBreak}
          onCard={(uid) => void tap(uid)}
          onForget={onForget}
        />
      )}
    </main>
  );
}
