// npm run doctor: prints what a bug report needs about your setup, and nothing personal.
// No usernames, folder paths, tokens or Nightscout addresses are read or printed.
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { arch, platform, release } from 'node:os';

const run = (cmd, args) => {
  try { return execFileSync(cmd, args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim(); } catch { return null; }
};
const major = (v) => Number.parseInt(String(v).replace(/^v/, ''), 10);

const mac = platform() === 'darwin';
const node = process.version;
const checks = [];
const note = (ok, text) => checks.push(`${ok ? 'ok     ' : 'PROBLEM'} ${text}`);

const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
const productVersion = run('sw_vers', ['-productVersion']);
const chip = run('sysctl', ['-n', 'machdep.cpu.brand_string']);

note(mac, mac ? `macOS ${productVersion ?? release()}` : `${platform()} (LoopStack's desktop app is for macOS)`);
note(mac && arch() === 'arm64', `Chip: ${chip ?? arch()} (${arch()}). Apple silicon is needed.`);
note(major(node) >= 20, `Node ${node}. Version 20 or later is needed.`);
const git = run('git', ['--version']);
note(!!git, git ?? 'Git was not found.');
const npm = run('npm', ['--version']);
note(!!npm, `npm ${npm ?? 'was not found'}`);
note(existsSync(new URL('../node_modules', import.meta.url)), 'npm install has been run in the LoopStack folder');
note(existsSync(new URL('../desktop/node_modules', import.meta.url)), 'npm --prefix desktop install has been run');
const built = existsSync(new URL('../desktop/release/mac-arm64/LoopStack.app', import.meta.url));
note(built, built ? 'The app is built (desktop/release/mac-arm64/LoopStack.app)' : 'The app is not built yet. Run: npm run desktop:dist');
const widget = existsSync(new URL('../desktop/release/mac-arm64/LoopStack.app/Contents/PlugIns/LoopStackWidget.appex', import.meta.url));
checks.push(`info    Widget in the built app: ${widget ? 'yes' : 'no (it needs Xcode and an Apple developer team; the app works without it)'}`);
const xcode = run('xcodebuild', ['-version']);
checks.push(`info    Xcode: ${xcode ? xcode.split('\n')[0] : 'not installed (only needed for the widget and the iPhone app)'}`);

const commit = run('git', ['rev-parse', '--short', 'HEAD']);
const dirty = run('git', ['status', '--porcelain']);

console.log('Paste everything below into your bug report. It has no personal data.\n');
console.log('```');
console.log(`LoopStack ${pkg.version}${commit ? ` (commit ${commit}${dirty ? ', with local changes' : ''})` : ''}`);
for (const c of checks) console.log(c);
console.log('```');
