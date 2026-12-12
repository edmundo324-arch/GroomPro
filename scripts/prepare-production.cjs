const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { ROOT } = require('./database-config.cjs');

const {createHash} = require('node:crypto');
const inventoryFile = 'groompro-browser-assets.json';
const outputDirectory = () => path.resolve(ROOT, process.env.GROOMPRO_BUILD_DIR || '.next');

function browserAssets(directory) {
  const read = file => JSON.parse(fs.readFileSync(path.join(directory, file), 'utf8'));
  const app = read('app-build-manifest.json');
  const pages = read('build-manifest.json');
  if (!app.pages['/page']?.length || !pages.rootMainFiles?.length) throw Error('Missing browser entry points.');
  const assets = new Set([...Object.values(app.pages).flat(), ...Object.values(pages.pages).flat(),
    ...pages.rootMainFiles, ...pages.polyfillFiles, ...pages.lowPriorityFiles]);
  // Include lazy chunks as well as the scripts and styles linked from the document.
  for (const entry of fs.readdirSync(path.join(directory, 'static'), {recursive:true})) {
    if (/\.(js|css)$/.test(entry)) assets.add('static/' + entry.split(path.sep).join('/'));
  }
  const hashes = {};
  for (const asset of [...assets].sort()) {
    if (!asset.startsWith('static/') || asset.split('/').includes('..')) throw Error('Invalid browser asset path.');
    const bytes = fs.readFileSync(path.join(directory, asset));
    if (!bytes.length) throw Error('Empty browser asset: ' + asset);
    hashes[asset] = createHash('sha256').update(bytes).digest('hex');
  }
  return {build:fs.readFileSync(path.join(directory, 'BUILD_ID'), 'utf8').trim(), hashes};
}

function built(directory = outputDirectory()) {
  try {
    const manifests = ['routes-manifest.json', 'required-server-files.json', 'server/pages-manifest.json'];
    for (const file of manifests) JSON.parse(fs.readFileSync(path.join(directory, file), 'utf8'));
    const expected = JSON.parse(fs.readFileSync(path.join(directory, inventoryFile), 'utf8'));
    return JSON.stringify(expected) === JSON.stringify(browserAssets(directory));
  } catch { return false; }
}

function snapshot(directory, target) {
  // next build can replace the build folder while an earlier web process is still serving it.
  fs.cpSync(directory, target, {recursive:true, errorOnExist:true, force:false,
    filter:source => !['cache','diagnostics','types','trace'].includes(path.relative(directory,source).split(path.sep)[0])});
  if (!built(target)) throw Error('The web runtime copy failed its browser asset check.');
}

// GoDaddy may start the app while its separate setup process is still installing.
async function waitForInstall() {
  const deadline = Date.now() + 120000;
  let waiting = false;
  for (;;) {
    try {
      for (const name of ['@next/env', 'next/dist/bin/next', 'next/dist/compiled/cookie', '@prisma/client', '.prisma/client/default']) require.resolve(name);
      // The placeholder client also resolves during npm install. Only the generated
      // client has our schema. Probe without loading the placeholder into Node's cache.
      require.resolve('.prisma/client/schema.prisma');
      return;
    } catch (error) {
      if (error.code !== 'MODULE_NOT_FOUND' || Date.now() >= deadline) throw error;
      if (!waiting) console.log('GroomPro: waiting for the hosting installation to finish.');
      waiting = true;
      await new Promise(resolve => setTimeout(resolve, 1000));
    }
  }
}

async function prepareBuild(force = false) {
  // An OS-owned lock disappears if a build is stopped. Separate checkouts do not share it.
  const net = require('node:net');
  const key = require('node:crypto').createHash('sha256').update(ROOT).digest('hex').slice(0, 24);
  const socket = process.platform === 'win32' ? '\\\\.\\pipe\\groompro-' + key :
    process.platform === 'linux' ? '\0groompro-' + key : path.join(require('node:os').tmpdir(), 'groompro-' + key + '.sock');
  const lock = net.createServer(connection => connection.end());
  let waited = false;
  for (;;) {
    try {
      await new Promise((resolve, reject) => {
        function failed(error) {
          lock.removeListener('listening', acquired);
          reject(error);
        }
        function acquired() {
          lock.removeListener('error', failed);
          resolve();
        }
        lock.once('error', failed);
        lock.once('listening', acquired);
        lock.listen(socket);
      });
      break;
    } catch (error) {
      if (error.code !== 'EADDRINUSE') throw error;
      if (!waited) console.log('GroomPro: waiting for the production build already in progress.');
      waited = true;
      await new Promise(resolve => setTimeout(resolve, 1000));
    }
  }
  try {
    const directory = outputDirectory();
    if ((force && !waited) || !built(directory)) {
      console.log('GroomPro: preparing the production site before opening it.');
      // The host installs the lockfile before build. A second npm ci can remove files used by a running preview.
      await waitForInstall();
      run([require.resolve('prisma/build/index.js'), 'generate']);
      run([require.resolve('./build-godaddy-schema-sql.cjs')]);
      // Settings indexes ship with the release. Deployment must leave tracked files clean.
      run([require.resolve('next/dist/bin/next'), 'build']);
      fs.writeFileSync(path.join(directory, inventoryFile), JSON.stringify(browserAssets(directory)));
    }
    if (!built(directory)) throw Error('GroomPro production browser assets are incomplete.');
    if (process.send) {
      const target = fs.mkdtempSync(path.join(ROOT, '.next-runtime-'));
      try {
        snapshot(directory, target);
        process.send({runtimeDirectory:path.basename(target)});
      } catch (error) {
        fs.rmSync(target,{recursive:true,force:true});
        throw error;
      }
    }
  } finally {
    await new Promise(resolve => lock.close(resolve));
  }
}

function run(args) {
  const result = spawnSync(process.execPath, args, { cwd: ROOT, env: process.env, stdio: 'inherit' });
  if (result.error) throw result.error;
  if (result.status !== 0) throw Error('GroomPro production preparation failed. See the preceding build output.');
}

if (require.main === module) prepareBuild(process.argv.includes('--rebuild')).catch(error => {
  console.error(error.message);
  process.exitCode = 1;
});
module.exports = { waitForInstall, prepareBuild, built, browserAssets, snapshot };
