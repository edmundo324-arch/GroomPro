const test = require('node:test');
const assert = require('node:assert/strict');
require('./load-ts.cjs');
const {findFields} = require('../src/lib/field-guide.ts');
const {findSettings, settingsResultKey} = require('../src/lib/settings-search.ts');

test('Guide search distinguishes birthdays and locates PIN timeout before opening a settings tab', () => {
  const paths = findFields('Birthday').map(field => field.path);
  assert(paths.includes('Customer Profile → Details → Birthday'));
  assert(paths.includes('Customer Profile → Pets → Edit pet → Birthday'));
  const keys = findSettings('Service categories', 'ADMIN').map(settingsResultKey);
  assert(keys.length > 0);
  assert.equal(new Set(keys).size, keys.length);
  assert.equal(findSettings('PIN', 'ADMIN')[0].anchor, 'employee-pin-timeout');
});
