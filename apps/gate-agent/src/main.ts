import { createAgentServer } from './agent-server.js';
import { loadConfig } from './config.js';
import { HttpLibrary } from './library.js';
import { log } from './log.js';
import { PassThrough } from './pass-through.js';
import { TapForwarder } from './tap-forwarder.js';
import { FileTapStore } from './tap-store.js';

try {
  const config = loadConfig();
  const forwarder = new TapForwarder(new FileTapStore(config.DATA_DIR), new HttpLibrary(config));
  const server = createAgentServer(config, forwarder, new PassThrough(config.SERVER_URL));

  // The port comes first: if another agent is running here, this one must not touch the stored taps.
  await new Promise<void>((resolve, reject) => {
    server.once('error', reject).listen(config.PORT, config.HOST, resolve);
  });
  await forwarder.start();
  log(`Gate ${config.GATE_ID} sends taps to ${config.SERVER_URL.origin}. Kiosk page: http://localhost:${config.PORT}/kiosk`);

  for (const signal of ['SIGINT', 'SIGTERM'] as const) {
    process.once(signal, () => {
      forwarder.stop();
      server.close();
      server.closeAllConnections();
    });
  }
} catch (error) {
  console.error((error as Error).message);
  process.exitCode = 1;
}
