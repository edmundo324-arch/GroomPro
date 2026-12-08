// Run the optional report fixture alongside the site so its transactions never delay opening the shop.
require('tsx/cjs/api').require('./report-sample-work.ts',__filename).repairHostedSample().catch(error=>{
  console.warn('Report sample update deferred until next startup:',String(error.message).replace(/mysql:\/\/[^\s"']+/g,'mysql://[redacted]'));
  process.exitCode=1;
});
