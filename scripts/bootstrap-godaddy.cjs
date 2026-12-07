// HOSTED DATABASE STARTUP STARTS HERE
const fs = require('node:fs');
const path = require('node:path');
const { PrismaClient } = require('@prisma/client');
const { ROOT, loadEnvironment, databaseUrl } = require('./database-config.cjs');
function statements(sql) {
  return sql.replace(/^--.*$/gm, '').split(/;\s*(?:\r?\n|$)/).map(s => s.trim()).filter(Boolean);
}
function schemaPlan(sql) {
  const all = statements(sql);
  const tables = all.filter(s => /^CREATE TABLE/i.test(s)).map(statement => {
    const name = statement.match(/^CREATE TABLE(?: IF NOT EXISTS)? `([^`]+)`/)[1];
    const columns = [...statement.matchAll(/^\s*`([^`]+)` (.+?)(?:,)?$/gm)]
      .map(([, name, definition]) => ({ name, definition: definition.replace(/,$/, '') }));
    return { name, statement, columns };
  });
  if (!tables.length || new Set(tables.map(t => t.name)).size !== tables.length) throw new Error('Invalid schema bundle.');
  return { all, tables };
}
async function verify(db, plan) {
  const rows = await db.$queryRaw`SELECT TABLE_NAME AS tableName, COLUMN_NAME AS columnName FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE()`;
  const present = new Set(rows.map(r => `${r.tableName}.${r.columnName}`.toLowerCase()));
  const missing = plan.tables.flatMap(t => t.columns.filter(c => !present.has(`${t.name}.${c.name}`.toLowerCase())).map(c => `${t.name}.${c.name}`));
  if (missing.length) throw new Error(`Database schema is incomplete: ${missing.join(', ')}`);
  const status = await db.$queryRaw`SELECT COLUMN_TYPE AS columnType FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='Ticket' AND COLUMN_NAME='status'`;
  if (!status[0]?.columnType.includes("'NO_SHOW'")) throw new Error('Ticket.status requires a reviewed migration to include NO_SHOW.');
  // Check read access without fetching rows. Small batches stay below MySQL's
  // joined-table limit and avoid materializing a derived table for each probe.
  for (let offset = 0; offset < plan.tables.length; offset += 8) {
    const batch = plan.tables.slice(offset, offset + 8);
    const columns = batch.flatMap(t => t.columns.map(c => '`' + t.name + '`.`' + c.name + '`'));
    const tables = batch.map(t => '`' + t.name + '`');
    await db.$queryRawUnsafe('SELECT ' + columns.join(', ') + ' FROM ' + tables.join(' CROSS JOIN ') + ' LIMIT 0');
  }
  return plan.tables.length;
}
async function bootstrap(db, plan) {
  // Pin the advisory lock to one connection. DDL autocommits in MySQL;
  // metadata checks let a repeat run resume a partially completed bootstrap.
  return db.$transaction(async tx => {
    const lock = await tx.$queryRaw`SELECT GET_LOCK(CONCAT('groompro:', LEFT(SHA2(DATABASE(), 256), 48)), 60) AS acquired`;
    if (Number(lock[0]?.acquired) !== 1) throw new Error('Another database bootstrap is still running.');
    try {
      for (const table of plan.tables) {
        await tx.$executeRawUnsafe(table.statement.replace(/^CREATE TABLE(?: IF NOT EXISTS)?/, 'CREATE TABLE IF NOT EXISTS'));
        const columns = await tx.$queryRaw`SELECT COLUMN_NAME AS name FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME=${table.name}`;
        const names = new Set(columns.map(c => c.name));
        for (const c of table.columns) {
          if (!names.has(c.name)) await tx.$executeRawUnsafe(`ALTER TABLE \`${table.name}\` ADD COLUMN \`${c.name}\` ${c.definition}`);
        }
      }
      for (const statement of plan.all.filter(s => /^ALTER TABLE/i.test(s))) {
        const match = statement.match(/^ALTER TABLE `([^`]+)` ADD CONSTRAINT `([^`]+)`/);
        if (!match) throw new Error('Unsupported schema statement; review the generated bundle.');
        const existing = await tx.$queryRaw`SELECT CONSTRAINT_NAME FROM information_schema.TABLE_CONSTRAINTS WHERE CONSTRAINT_SCHEMA=DATABASE() AND TABLE_NAME=${match[1]} AND CONSTRAINT_NAME=${match[2]}`;
        if (!existing.length) await tx.$executeRawUnsafe(statement);
      }
      for (const statement of plan.all.filter(s => /^INSERT IGNORE INTO FeatureModule/i.test(s))) await tx.$executeRawUnsafe(statement);
      // The previous bootstrap created this exact enum before failing on jobTitle.
      // Append the new value without changing any existing value or ordinal.
      const status = await tx.$queryRaw`SELECT COLUMN_TYPE AS columnType FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='Ticket' AND COLUMN_NAME='status'`;
      if (status[0]?.columnType === "enum('OPEN','CONFIRMED','CHECKED_IN','IN_PROGRESS','READY','CLOSED','CANCELLED')") {
        await tx.$executeRawUnsafe("ALTER TABLE `Ticket` MODIFY COLUMN `status` ENUM('OPEN','CONFIRMED','CHECKED_IN','IN_PROGRESS','READY','CLOSED','CANCELLED','NO_SHOW') NOT NULL DEFAULT 'OPEN'");
      }
      const tender = await tx.$queryRaw`SELECT COLUMN_TYPE AS types FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='Payment' AND COLUMN_NAME='paymentType'`;
      if (tender[0]?.types === "enum('CASH','VISA','MASTERCARD','AMEX','DISCOVER','DEBIT','GIFT_CARD','OTHER')") {
        await tx.$executeRawUnsafe("ALTER TABLE Payment MODIFY paymentType ENUM('CASH','VISA','MASTERCARD','AMEX','DISCOVER','DEBIT','GIFT_CARD','OTHER','CHECK') NOT NULL");
      }
      for (const table of ["TicketLine", "PackageItem"]) {
        const roles = await tx.$queryRaw`SELECT COLUMN_TYPE AS columnType FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME=${table} AND COLUMN_NAME='role'`;
        const type = roles[0]?.columnType;
        if (type && !type.includes("'DRY'")) {
          if (type !== "enum('PREP','BATH','GROOM','ADD_ON','PRODUCT')") throw Error("Unexpected workflow enum; migration review required.");
          await tx.$executeRawUnsafe("ALTER TABLE `" + table + "` MODIFY COLUMN `role` ENUM('PREP','BATH','GROOM','ADD_ON','PRODUCT','DRY') NOT NULL DEFAULT 'ADD_ON'");
        }
      }
      await require("./developer-role-migration.cjs").migrateDeveloperRole(tx);
      await require("./platform-owner-migration.cjs").migrateOwnerRole(tx);
      await require("./import-foundation-migration.cjs").migrateImportFoundation(tx);
      const promoted=await require("./promote-development-admins.cjs").promoteDevelopmentAdmins(tx);
      if(promoted)console.log(`GroomPro: converted ${promoted} existing development Admin accounts to Developer.`);
      await require("./platform-owner-migration.cjs").promoteCompanyOwners(tx);
      return await verify(tx, plan);
    } finally {
      await tx.$queryRaw`SELECT RELEASE_LOCK(CONCAT('groompro:', LEFT(SHA2(DATABASE(), 256), 48))) AS released`;
    }
  }, { maxWait: 65000, timeout: 240000 });
}
async function registerCustomerContactFeature(tx) {
  const code = 'CUSTOMER_TEXT_CALL';
  const inserted = await tx.featureModule.createMany({ skipDuplicates: true, data: [{
    code, name: 'Customer Texting & Calling', description: 'Send customer SMS and open the device dialer from a customer profile.',
  }] });
  if (!inserted.count) return;
  const plans = await tx.subscriptionPlan.findMany({ select: { code: true } });
  if (plans.length) await tx.planFeature.createMany({
    data: plans.map(plan => ({ planCode: plan.code, featureCode: code })),
  });
}

async function applyDemoContacts(db) {
  const file = path.join(ROOT, 'transfer-data', 'GroomPro-Demo-Customer-Contacts.sql');
  const commands = statements(fs.readFileSync(file, 'utf8'));
  const report = commands.pop();
  if (commands.shift() !== 'START TRANSACTION' || commands.pop() !== 'COMMIT' || !report?.startsWith('SELECT @groompro_addresses_filled ')) {
    throw new Error('Invalid demo contact transaction.');
  }
  return db.$transaction(async tx => {
    for (const command of commands) await tx.$executeRawUnsafe(command);
    const [summary] = await tx.$queryRawUnsafe(report);
    return {
      addresses: Number(summary.addresses_completed),
      phones: Number(summary.phones_added),
      reenabled: Number(summary.phones_reenabled),
    };
  }, { timeout: 30000 });
}

async function main() {
  loadEnvironment();
  console.log('GroomPro: starting schema bootstrap v2 (47-table recovery).');
  process.env.DATABASE_URL = databaseUrl();
  const filename = path.join(ROOT, 'godaddy-groompro-schema.sql');
  const sql = fs.existsSync(filename) ? fs.readFileSync(filename, 'utf8') : require('./build-godaddy-schema-sql.cjs').buildSchema();
  const plan = schemaPlan(sql);
  const db = new PrismaClient();
  try {
    const count = process.argv.includes('--verify-only') ? await verify(db, plan) : await bootstrap(db, plan);
    if(!process.argv.includes("--verify-only")){const repaired=await require("./repair-demo-hours.cjs").repairDemoHours(db);if(repaired)console.log(`GroomPro: corrected ${repaired} untouched demo appointments to location time.`)}
    if(!process.argv.includes("--verify-only")){const changed=await require("./upgrade-imported-services.cjs").upgradeImportedServices(db);if(changed)console.log(`GroomPro: separated imported service fields for ${changed} services; original values retained.`)}
    if (!process.argv.includes('--verify-only')) {
      const corrected=await require('./correct-online-acceptance.cjs').correctOnlineAcceptance(db);
      if(corrected)console.log(`GroomPro: corrected ${corrected} upcoming online bookings to Accepted; recorded customer confirmations retained.`);
      await db.$transaction(registerCustomerContactFeature);
      await db.featureModule.createMany({skipDuplicates:true,data:[{code:'VISUAL_CAMPAIGNS',name:'Email & Text Campaign Builder',description:'Design and run visual campaigns using the business’s text and email templates.'},{code:'SEVEN_STAGE_GROOMING',name:'Seven-stage grooming workflow',description:'Track each dog’s care stages and actual stage times separately from booked services and employee pay.'}]});
      await db.$transaction(async tx=>{
        for(const plan of require('../src/lib/factory-subscription-plans.json')){
          const inserted=await tx.subscriptionPlan.createMany({skipDuplicates:true,data:[{code:plan.code,name:plan.name,monthlyCents:plan.monthlyCents}]});
          if(inserted.count)await tx.planFeature.createMany({skipDuplicates:true,data:plan.features.map(featureCode=>({planCode:plan.code,featureCode}))});
        }
      });
      const { addresses, phones, reenabled } = await applyDemoContacts(db);
      if (addresses || phones || reenabled) console.log(`GroomPro demo contacts: ${addresses} addresses completed, ${phones} phones added, ${reenabled} phones re-enabled.`);
    }
    if (!process.argv.includes('--verify-only')) {
      try {
        const summary = await require('tsx/cjs/api').require('./rubber-doggies-report-history.ts', __filename).applyReportHistory(db);
        if (summary) console.log('Rubber Doggies report history:', summary);
      } catch (error) {
        // This optional report fixture runs in its own transaction after schema verification.
        console.warn('Report history update deferred until next startup:', String(error.message).replace(/mysql:\/\/[^\s"']+/g, 'mysql://[redacted]'));
      }
    }
    if (process.send && process.platform === 'linux') {
      const loadedEngine = process.report.getReport().sharedObjects.find(file =>
        path.isAbsolute(file) && /^libquery_engine-.*[.]so[.]node$/.test(path.basename(file)));
      if (loadedEngine) await new Promise((resolve, reject) =>
        process.send({loadedEngine}, error => error ? reject(error) : resolve()));
    }
    console.log(`GroomPro: verified ${count} application tables and all required columns.`);
  } finally { await db.$disconnect(); }
}
if (require.main === module) main().catch(error => {
  console.error('GroomPro database bootstrap failed:', error.code || error.name, String(error.message).replace(/mysql:\/\/[^\s"']+/g, 'mysql://[redacted]'));
  process.exitCode = 1;
});
module.exports = { statements, schemaPlan, verify, bootstrap, applyDemoContacts };
// HOSTED DATABASE STARTUP ENDS HERE
