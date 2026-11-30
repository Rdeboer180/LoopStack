// electron-builder afterPack: put the native widget extension inside LoopStack.app
// (Contents/PlugIns) and sign the app so macOS will load it. The extension is built
// by widget/mac/build.sh (Xcode, your Apple Development identity). Without Xcode or
// an identity the app still ships; it just has no widget (the app reports that).
// Nothing here changes what the app reads or writes about Loop (SAFE-3).
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..', '..');
const appexSrc = path.join(root, 'widget', 'mac', 'build', 'Release', 'LoopStackWidget.appex');
const entitlements = path.join(__dirname, '..', 'build', 'entitlements.mac.plist');

const run = (cmd, args, opts = {}) => execFileSync(cmd, args, { stdio: ['ignore', 'pipe', 'pipe'], encoding: 'utf8', ...opts });

function identity() {
  if (process.env.LOOPSTACK_SIGN_IDENTITY) return process.env.LOOPSTACK_SIGN_IDENTITY;
  const out = run('security', ['find-identity', '-v', '-p', 'codesigning']);
  const m = out.match(/"(Apple Development: [^"]+)"/);
  return m ? m[1] : null;
}

/** Nested code, deepest first, so each seal covers already-sealed children. */
function nestedCode(app) {
  const found = [];
  const walk = (dir) => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const p = path.join(dir, e.name);
      if (p.endsWith('LoopStackWidget.appex')) continue; // signed by Xcode with its own entitlements
      if (e.isDirectory() || e.isSymbolicLink()) {
        if (e.isSymbolicLink()) continue;
        walk(p);
        if (/\.(framework|app|xpc)$/.test(e.name)) found.push(p);
      } else if (/\.(dylib|so)$/.test(e.name)) found.push(p);
    }
  };
  walk(path.join(app, 'Contents', 'Frameworks'));
  return found;
}

exports.default = async function embedWidget(context) {
  if (context.electronPlatformName !== 'darwin') return;
  const app = path.join(context.appOutDir, `${context.packager.appInfo.productFilename}.app`);
  try {
    if (!fs.existsSync(appexSrc)) run(path.join(root, 'widget', 'mac', 'build.sh'), []);
    if (!fs.existsSync(appexSrc)) throw new Error('the widget extension did not build');
    const id = identity();
    if (!id) throw new Error('no Apple Development signing identity in the keychain');
    const plugins = path.join(app, 'Contents', 'PlugIns');
    fs.mkdirSync(plugins, { recursive: true });
    fs.rmSync(path.join(plugins, 'LoopStackWidget.appex'), { recursive: true, force: true });
    run('ditto', [appexSrc, path.join(plugins, 'LoopStackWidget.appex')]);
    for (const p of nestedCode(app)) run('codesign', ['--force', '--sign', id, '--timestamp=none', p]);
    run('codesign', ['--force', '--sign', id, '--timestamp=none', '--entitlements', entitlements, app]);
    run('codesign', ['--verify', '--strict', app]);
    console.log(`  • widget embedded and app signed with ${id.replace(/\s*\(.*\)$/, '')}`);
  } catch (err) {
    console.warn(`  • widget NOT embedded: ${err && err.message ? err.message : err}`);
  }
};
