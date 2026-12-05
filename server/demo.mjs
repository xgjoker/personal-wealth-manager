import { readFileSync } from 'node:fs';
import { demoDatabase, openDatabase } from './database.mjs';
import { createPortfolio } from './portfolio.mjs';
import { start } from './start.mjs';

const fixture = JSON.parse(readFileSync(new URL('../tests/fixtures/demo-portfolio.json', import.meta.url), 'utf8'));
const lastDemoMonth = fixture.positionSnapshots.map(snapshot => snapshot.snapshotMonth).sort().at(-1);
const currentMonth = () => lastDemoMonth;
const database = openDatabase(demoDatabase);
try {
  const portfolio = createPortfolio(database, currentMonth);
  const status = portfolio.status();
  if (!status.institutionCount && !status.auditLogCount) portfolio.restore(fixture, { seed: true });
} finally {
  database.close();
}
start({ database: demoDatabase, port: Number(process.env.PWM_PORT ?? 4174), currentMonth });
