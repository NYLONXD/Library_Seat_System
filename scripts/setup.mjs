// Prepares a computer for development: settings, database, tables and demo data.
// Safe to run again. It never overwrites settings or data.
import { spawnSync } from 'node:child_process';
import { copyFileSync, existsSync } from 'node:fs';

for (const app of ['api', 'gate-agent']) {
  const file = `apps/${app}/.env`;
  if (existsSync(file)) continue;
  copyFileSync(`${file}.example`, file);
  console.log(`Created ${file}`);
}

for (const script of ['db:up', 'db:migrate', 'db:seed']) {
  const { status } = spawnSync(`npm run --silent ${script}`, { stdio: 'inherit', shell: true });
  if (status !== 0) {
    if (script === 'db:up') console.error('\nThe database did not start. Is Docker Desktop running?');
    process.exit(status ?? 1);
  }
}

console.log('\nReady. Start the API and the web app with: npm run dev');
