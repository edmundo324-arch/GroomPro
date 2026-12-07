/* READ PERFORMANCE BENCHMARK STARTS HERE */
const { performance } = require('node:perf_hooks');
const { createHash } = require('node:crypto');
const { PrismaClient } = require('@prisma/client');
const { loadEnvironment, databaseUrl } = require('./database-config.cjs');
const { verify, schemaPlan } = require('./bootstrap-godaddy.cjs');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');

async function measure(label, run, queryCount) {
  await run();
  const timings = [];
  let output, queries;
  for (let i = 0; i < 7; i++) {
    const before = queryCount(), start = performance.now();
    output = await run();
    timings.push(performance.now() - start);
    queries = queryCount() - before;
  }
  const medianMs = timings.sort((a, b) => a - b)[3].toFixed(2);
  const hash = createHash('sha256').update(JSON.stringify(output)).digest('hex');
  console.log(label, { medianMs, queries, hash });
}

async function main() {
  const tenantId = process.argv[2];
  if (!tenantId) throw Error('Pass the test tenant ID as the first argument.');
  loadEnvironment();
  const client = new PrismaClient({datasourceUrl: databaseUrl(), log: [{level: 'query', emit: 'event'}]});
  let queries = 0;
  client.$on('query', () => queries++);
  global.prisma = client;
  try {
    const load = file => require('tsx/cjs/api').require(file, __filename);
    const { customerStates } = load('../src/lib/appointment-customer-state.ts');
    const { findRecord } = load('../src/lib/offline-records.ts');
    const { appointmentBreakdowns } = load('../src/lib/report-appointments.ts');
    const tickets = await client.ticket.findMany({where: {tenantId}, orderBy: {id: 'asc'}, take: 500,
      include: {lines: true, pets: {include: {pet: true}}}});
    if (!tickets.length) throw Error('The test tenant must have appointments.');
    const count = () => queries;
    await measure('Calendar enrichment (' + tickets.length + ' tickets)', () => customerStates(tenantId, tickets), count);
    const customers = Array.from({length: 2000}, (_, i) => ({pets: [{id: 'p'+i}, {id: 'q'+i}]}));
    await measure('500 offline pet lookups', () => {
      let id;
      for (let i = 0; i < 500; i++) {
        const expected = 'p' + ((i * 17) % 2000);
        id = findRecord({customers}, 'pet', expected)?.id;
        if (id !== expected) throw Error('Incorrect pet returned');
      }
      return id;
    }, count);
    const rows = Array.from({length: 1500}, (_, i) => ({
      status: 'CLOSED', scheduledStart: new Date(Date.UTC(2026, 9, 15, i)), lines: []
    }));
    await measure('Appointment breakdown (1500 rows)', () => appointmentBreakdowns(rows, [], 'America/Chicago'), count);
    const sql = readFileSync(join(__dirname, '..', 'godaddy-groompro-schema.sql'), 'utf8');
    const plan = schemaPlan(sql);
    await measure('Schema access verification', () => verify(client, plan), count);
  } finally {
    await client.$disconnect();
  }
}
main().catch(error => { console.error(error.message); process.exitCode = 1; });
/* READ PERFORMANCE BENCHMARK ENDS HERE */
