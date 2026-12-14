// check.mjs: checks your app's code the way a reviewer would.
//
// Run it in your Expo project folder (the one with App.js and package.json):
//
//     node check.mjs
//
// Each line says PASS or FAIL, and a FAIL line says what came back instead. It reads your files fresh
// every time, so just run it again after a change. The checks call the functions in src/logic with values of
// their own, and read your screens as text, so they run without a phone. Trying the app on a phone is still
// your part: the test plan in the guide says what to try. You do not need to change this file.

import { existsSync, readFileSync, statSync } from 'node:fs';
import { register } from 'node:module';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { inspect, isDeepStrictEqual } from 'node:util';
import { isMainThread, parentPort, Worker, workerData } from 'node:worker_threads';

const SECONDS = 5;                                // the most time one check may take
const HERE = path.dirname(fileURLToPath(import.meta.url));

// ---------------------------------------------------------------- what the checks use
const CHECKS = [];

function check(name, fn) {
  CHECKS.push({ name, fn });
}

class Failed extends Error {}

function fail(message) {
  throw new Failed(message);
}

function show(value) {
  const text = inspect(value, { depth: 5, breakLength: Infinity, maxArrayLength: 40, maxStringLength: 200 });
  return text.length > 400 ? `${text.slice(0, 400)} (and more)` : text;
}

// expect(actual, wanted): the same value, compared all the way down (arrays and objects too).
function expect(actual, wanted, what = '') {
  if (!isDeepStrictEqual(actual, wanted)) {
    fail(`${what ? `${what}: ` : ''}got ${show(actual)}, expected ${show(wanted)}`);
  }
}

// ok(test, message): fail with the message when the test is false.
function ok(test, message) {
  if (!test) fail(message);
}

// throws(fn, what): the call must throw an Error; gives back its message.
function throws(fn, what) {
  try {
    fn();
  } catch (err) {
    if (err instanceof Failed || isTodo(err)) throw err;
    return String(err && err.message);
  }
  return fail(`${what}: expected an error, but it gave an answer instead`);
}

// fakeAsyncStorage(): a stand-in for AsyncStorage. Like the real one, every call returns a Promise and every
// value is kept as text. storage.calls lists what your code asked it to do.
function fakeAsyncStorage(start = {}) {
  const data = new Map(Object.entries(start).map(([k, v]) => [k, String(v)]));
  const calls = [];
  const later = (value) => new Promise((resolve) => setTimeout(() => resolve(value), 1));
  return {
    data,
    calls,
    getItem: (k) => { calls.push(['getItem', k]); return later(data.has(k) ? data.get(k) : null); },
    setItem: (k, v) => { calls.push(['setItem', k]); data.set(k, String(v)); return later(undefined); },
    removeItem: (k) => { calls.push(['removeItem', k]); data.delete(k); return later(undefined); },
    clear: () => { calls.push(['clear']); data.clear(); return later(undefined); },
    getAllKeys: () => { calls.push(['getAllKeys']); return later([...data.keys()]); },
    multiRemove: (keys) => { calls.push(['multiRemove', keys]); for (const k of keys) data.delete(k); return later(undefined); },
  };
}

// load('./src/logic/split.js'): your module, loaded fresh, or a message that says why it would not load.
async function load(file) {
  try {
    return await import(`${pathToFileURL(path.join(HERE, file)).href}?fresh=${Date.now()}`);
  } catch (err) {
    parentPort.postMessage({ type: 'fatal', text: `${file} could not be loaded, so no check ran.\n${describe(err)}` });
    setInterval(() => {}, 60000);              // wait here until the supervisor stops this thread
    return new Promise(() => {});
  }
}

function isTodo(err) {
  return err instanceof Error && /^TODO \d+/.test(err.message);
}

// Where an error happened in your files: "split.js line 42".
function whereIn(err) {
  for (const line of String(err && err.stack).split('\n')) {
    const m = line.match(/file:\/\/\/?(.+?):(\d+):\d+\)?$/);
    if (!m) continue;
    const name = path.basename(decodeURIComponent(m[1]).replace(/\?fresh=\d+$/, ''));
    if (name !== 'check.mjs') return `${name} line ${m[2]}`;
  }
  return '';
}

function describe(err) {
  if (err instanceof Failed) return err.message;
  if (isTodo(err)) return `not written yet: ${err.message}`;
  if (!(err instanceof Error)) return `your code threw ${show(err)}, not an Error`;
  const where = whereIn(err);
  let text = `${err.name}: ${err.message}${where ? ` (${where})` : ''}`;
  if (/react-native|expo|@react-navigation|async-storage/.test(err.message) || /react-native/.test(String(err.stack))) {
    text += '\nThe checks run without a phone, so the files in src/logic must not import react-native or an '
      + 'Expo package: keep those imports in the screens, and pass values to your functions instead';
  } else if (err.name === 'SyntaxError' && !where) {
    const at = String(err.stack).split('\n')[0];
    if (at.includes('file:')) text += `\nat ${at.replace(/^file:\/\/\/?/, '')}`;
  }
  return text;
}

// ---------------------------------------------------------------- reading your files as text
// The checks read your screens the way a reviewer reads the source: what each one draws and which props it
// passes. They never run the screens, so how the app looks and feels is for you to test on a phone.

// fileText('App.js'): the text of a file in this folder, or a FAIL that says it is missing.
function fileText(file) {
  const full = path.join(HERE, file);
  if (!existsSync(full)) fail(`${file} is missing: it should be in this folder, next to check.mjs`);
  return readFileSync(full, 'utf8');
}

function fileExists(file) {
  return existsSync(path.join(HERE, file));
}

function fileSize(file) {
  return statSync(path.join(HERE, file)).size;
}

// insideString(line, i): true when position i on this line is inside a string.
function insideString(line, i) {
  let open = null;
  for (let j = 0; j < i; j += 1) {
    const c = line[j];
    if (c === '\\') {
      j += 1;
    } else if (open) {
      if (c === open) open = null;
    } else if (c === '"' || c === "'" || c === '`') {
      if (line.indexOf(c, j + 1) !== -1) open = c;
    }
  }
  return open !== null;
}

// code('App.js'): the file's text with its comments blanked out (line numbers stay the same), so a comment
// that mentions a name does not count as using it.
function code(file) {
  const text = fileText(file).replace(/\r\n/g, '\n');
  const blanked = text.replace(/\/\*[\s\S]*?\*\//g, (c) => c.replace(/[^\n]/g, ' '));
  return blanked.split('\n').map((line) => {
    for (let i = line.indexOf('//'); i !== -1; i = line.indexOf('//', i + 2)) {
      const before = i === 0 ? ' ' : line[i - 1];
      if (/[\s;,{}()]/.test(before) && !insideString(line, i)) return line.slice(0, i);
    }
    return line;
  }).join('\n');
}

// The end of the {...} that starts at text[i]: strings are skipped, but only within one line, so an
// apostrophe in words on the screen does not throw the count off.
function braceEnd(text, i) {
  let depth = 0;
  for (let j = i; j < text.length; j += 1) {
    const c = text[j];
    if (c === '"' || c === "'" || c === '`') {
      const lineEnd = c === '`' ? text.length : (text.indexOf('\n', j) === -1 ? text.length : text.indexOf('\n', j));
      let k = j + 1;
      while (k < lineEnd && text[k] !== c) k += text[k] === '\\' ? 2 : 1;
      if (k < lineEnd) j = k;
    } else if (c === '{') {
      depth += 1;
    } else if (c === '}') {
      depth -= 1;
      if (depth === 0) return j;
    }
  }
  return text.length - 1;
}

function lineAt(text, index) {
  return text.slice(0, index).split('\n').length;
}

// tags(text, 'TextInput'): every <TextInput ...> in the text, as { name, props, line, body }. props maps each
// prop to its value as written: "decimal-pad" for keyboardType="decimal-pad" or keyboardType={'decimal-pad'},
// the code inside the braces for anything else, and 'true' for a prop with no value. body is what sits
// between <TextInput> and </TextInput> (empty for <TextInput />).
function tags(text, name) {
  const found = [];
  const re = new RegExp(`<${name.replace(/\./g, '\\.')}(?=[\\s/>])`, 'g');
  for (let m = re.exec(text); m; m = re.exec(text)) {
    const props = {};
    let i = m.index + m[0].length;
    let closed = false;
    while (i < text.length) {
      while (/\s/.test(text[i])) i += 1;
      if (text[i] === '/' && text[i + 1] === '>') {
        closed = true;
        i += 2;
        break;
      }
      if (text[i] === '>') {
        i += 1;
        break;
      }
      if (text[i] === '{') {
        const end = braceEnd(text, i);
        props['...'] = text.slice(i + 1, end).trim();
        i = end + 1;
        continue;
      }
      const key = /^[A-Za-z_$][\w$.:-]*/.exec(text.slice(i, i + 80));
      if (!key) {
        i += 1;
        continue;
      }
      i += key[0].length;
      while (/\s/.test(text[i])) i += 1;
      if (text[i] !== '=') {
        props[key[0]] = 'true';
        continue;
      }
      i += 1;
      while (/\s/.test(text[i])) i += 1;
      if (text[i] === '"' || text[i] === "'") {
        const end = text.indexOf(text[i], i + 1);
        props[key[0]] = text.slice(i + 1, end);
        i = end + 1;
      } else if (text[i] === '{') {
        const end = braceEnd(text, i);
        const inner = text.slice(i + 1, end).trim();
        const lone = /^(['"])([^'"]*)\1$/.exec(inner);
        props[key[0]] = lone ? lone[2] : inner;
        i = end + 1;
      }
    }
    let body = '';
    if (!closed) {
      const open = new RegExp(`<${name.replace(/\./g, '\\.')}(?=[\\s>])`, 'g');
      const shut = new RegExp(`</${name.replace(/\./g, '\\.')}\\s*>`, 'g');
      let depth = 1;
      let at = i;
      for (;;) {
        open.lastIndex = at;
        shut.lastIndex = at;
        const o = open.exec(text);
        const s = shut.exec(text);
        if (!s) {
          at = text.length;
          break;
        }
        if (o && o.index < s.index) {
          const selfClose = text.slice(o.index, text.indexOf('>', o.index) + 1).endsWith('/>');
          if (!selfClose) depth += 1;
          at = o.index + 1;
        } else {
          depth -= 1;
          at = s.index;
          if (depth === 0) break;
          at = s.index + 1;
        }
      }
      body = text.slice(i, at);
    }
    found.push({ name, props, line: lineAt(text, m.index), body });
  }
  return found;
}

// uses(text, 'useState'): true when the name is called, as in
// useState( or useState<...>(.
function uses(text, name) {
  return new RegExp(`\\b${name.replace(/\./g, '\\.')}\\s*\\(`).test(text);
}

// importsFrom(text, 'react-native'): the names a file imports from a package, as a list.
function importsFrom(text, from) {
  const names = [];
  const re = new RegExp(`import\\s+((?:(?!\\bimport\\b)[\\s\\S])*?)\\s+from\\s+['"]${from.replace(/[/.]/g, '\\$&')}['"]`, 'g');
  for (const m of text.matchAll(re)) {
    const part = m[1];
    const braces = /\{([\s\S]*?)\}/.exec(part);
    if (braces) names.push(...braces[1].split(',').map((n) => n.trim().split(/\s+as\s+/)[0]).filter(Boolean));
    const lead = part.replace(/\{[\s\S]*?\}/, '').replace(/,/g, ' ').trim();
    if (lead) names.push(lead.replace(/^\*\s+as\s+/, ''));
  }
  return names;
}

// appConfig(): the "expo" part of app.json. packageJson(): package.json, read as JSON.
function readJson(file) {
  const text = fileText(file);
  try {
    return JSON.parse(text);
  } catch (err) {
    return fail(`${file} is not valid JSON: ${err.message}. Look for a missing comma or quote near there`);
  }
}

function appConfig() {
  const json = readJson('app.json');
  ok(json && typeof json.expo === 'object', 'app.json has no "expo": { ... } part');
  return json.expo;
}

function packageJson() {
  return readJson('package.json');
}

// pngSize('assets/icon.png'): { width, height } from the picture's header, or a FAIL if it is not a PNG.
function pngSize(file) {
  const full = path.join(HERE, file);
  if (!existsSync(full)) fail(`${file} is missing`);
  const head = readFileSync(full).subarray(0, 24);
  ok(head.length === 24 && head.readUInt32BE(0) === 0x89504e47 && head.toString('latin1', 12, 16) === 'IHDR',
    `${file} is not a PNG picture (an app icon must be a .png file)`);
  return { width: head.readUInt32BE(16), height: head.readUInt32BE(20) };
}

// ---------------------------------------------------------------- the supervisor (the first thread)
// The checks run in a second thread, so a loop that never ends can be stopped after SECONDS and the
// checks after it still run.
function runFrom(from) {
  return new Promise((resolve) => {
    const worker = new Worker(new URL(import.meta.url), { workerData: { from }, stdout: true, stderr: true });
    let total = 0;
    let passed = 0;
    let current = null;
    let logs = [];
    let timer = null;
    let settled = false;
    const finish = (stoppedAt) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      worker.terminate();
      resolve({ total, passed, stoppedAt });
    };
    const report = (good, name, detail) => {
      console.log(`  ${good ? 'PASS' : 'FAIL'}  ${name}`);
      if (detail) for (const line of detail.split('\n')) console.log(`        ${line}`);
      for (const line of logs.slice(0, 5)) console.log(`        console.log in your code: ${line}`);
      if (logs.length > 5) console.log(`        (and ${logs.length - 5} more console.log lines)`);
      logs = [];
    };
    worker.stdout.on('data', (d) => process.stdout.write(d));
    worker.stderr.on('data', (d) => process.stdout.write(d));
    worker.on('message', (m) => {
      if (m.type === 'total') total = m.n;
      if (m.type === 'log') logs.push(m.text);
      if (m.type === 'done') finish(null);
      if (m.type === 'fatal') {
        console.log(m.text);
        finish(null);
      }
      if (m.type === 'start') {
        current = m;
        clearTimeout(timer);
        timer = setTimeout(() => {
          report(false, m.name, `still running after ${SECONDS} seconds: look for a loop that never ends`);
          finish(m.i);
        }, SECONDS * 1000);
      }
      if (m.type === 'result') {
        clearTimeout(timer);
        current = null;
        if (m.ok) passed += 1;
        report(m.ok, m.name, m.detail);
      }
    });
    worker.on('error', (err) => {
      if (settled) return;
      if (current) {
        report(false, current.name, describe(err));
        finish(current.i);
      } else {
        console.log(describe(err));
        finish(null);
      }
    });
    worker.on('exit', () => {
      if (current && !settled) {
        report(false, current.name, 'it waited for something that never happened (a Promise that never settles?)');
        finish(current.i);
      } else {
        finish(null);
      }
    });
  });
}

if (isMainThread) {
  console.log('Checking your app\n');
  let from = 0;
  let total = 0;
  let passed = 0;
  for (;;) {
    const r = await runFrom(from);
    total = Math.max(total, r.total);
    passed += r.passed;
    if (r.stoppedAt === null) break;
    from = r.stoppedAt + 1;
  }
  if (total > 0) console.log(`\n${passed} of ${total} checks passed.`);
  process.exit(total > 0 && passed === total ? 0 : 1);
}

// ---------------------------------------------------------------- the checks (the second thread)
// Your app's .js files use import and export, as Expo reads them, and leave out ".js" in their imports:
// these two small rules let Node.js load them the same way.
const HOOKS = `
export async function resolve(specifier, context, nextResolve) {
  try {
    return await nextResolve(specifier, context);
  } catch (err) {
    if (!/^[.][.]?[/]/.test(specifier)) throw err;
    const [bare, query] = specifier.split('?');
    for (const ending of ['.js', '/index.js']) {
      try {
        return await nextResolve(bare + ending + (query ? '?' + query : ''), context);
      } catch {}
    }
    throw err;
  }
}
export async function load(url, context, nextLoad) {
  if (url.startsWith('file:') && /[.]js([?]|$)/.test(url) && !url.includes('/node_modules/')) {
    return nextLoad(url, { ...context, format: 'module' });
  }
  return nextLoad(url, context);
}`;
register(`data:text/javascript,${encodeURIComponent(HOOKS)}`);

for (const level of ['log', 'info', 'warn', 'error', 'debug']) {
  console[level] = (...args) => parentPort.postMessage({
    type: 'log', text: args.map((a) => (typeof a === 'string' ? a : show(a))).join(' ').slice(0, 300),
  });
}

const PACKAGES = ['@react-native-async-storage/async-storage', '@react-navigation/native',
  '@react-navigation/native-stack', 'react-native-screens', 'react-native-safe-area-context', 'expo-splash-screen'];
const HABITS = [
  { id: 'h1', name: 'Drink 8 glasses of water', done: ['2026-12-06', '2026-12-07'] },
  { id: 'h2', name: 'Read 10 pages', done: [] },
];
// The placeholder pictures create-expo-app makes. A release needs pictures of its own.
const PLACEHOLDERS = ['icon.png', 'adaptive-icon.png', 'splash-icon.png', 'favicon.png', 'android-icon-foreground.png',
  'android-icon-background.png', 'android-icon-monochrome.png'];
// Four or more words in capitals in a row: a line of the store listing that still has to be written.
const UNWRITTEN = /\b[A-Z]{2,}(?:[\s,.:'()-]+[A-Z]{2,}){3,}/;
const COLOUR = /^#[0-9a-fA-F]{6}$/;

// picture(value, what): the file an app.json setting points to, after checking that it is set, is not one
// of create-expo-app's placeholders, and exists.
function picture(value, what) {
  ok(typeof value === 'string' && value, `set ${what} in app.json to your picture, such as "./assets/app/icon.png"`);
  const file = value.replace(/^\.\//, '');
  const placeholder = PLACEHOLDERS.includes(file.split('/').pop()) && /^assets\/(images\/)?[^/]+$/.test(file);
  ok(!placeholder, `${what} is still ${value}, the placeholder create-expo-app made: run node make-icons.mjs (or `
    + 'save your own picture in assets/app/) and point to that picture instead');
  ok(fileExists(file), `${what} is ${value}, but there is no such file: run node make-icons.mjs first`);
  return file;
}

// imageInfo('store/screenshot-1.png'): { kind, width, height, alpha } for a PNG or a JPEG picture.
function imageInfo(file) {
  ok(fileExists(file), `${file} is missing`);
  const bytes = readFileSync(path.join(HERE, file));
  if (bytes.length > 26 && bytes.readUInt32BE(0) === 0x89504e47) {
    return { kind: 'PNG', width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20), alpha: [4, 6].includes(bytes[25]) };
  }
  if (bytes[0] === 0xff && bytes[1] === 0xd8) {
    let i = 2;
    while (i + 9 < bytes.length) {
      const marker = bytes[i + 1];
      if (bytes[i] !== 0xff || marker === 0xff) {
        i += 1;
      } else if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) {
        return { kind: 'JPEG', width: bytes.readUInt16BE(i + 7), height: bytes.readUInt16BE(i + 5), alpha: false };
      } else if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd8)) {
        i += 2;
      } else {
        i += 2 + bytes.readUInt16BE(i + 2);
      }
    }
  }
  return fail(`${file} is not a PNG or a JPEG picture`);
}

// listing('short description'): the text under that "## ..." heading of store-listing.md.
function listing(start) {
  const parts = {};
  let head = null;
  for (const line of fileText('store-listing.md').replace(/\r\n/g, '\n').split('\n')) {
    const m = /^##\s+(.+?)\s*$/.exec(line);
    if (m) {
      head = m[1].toLowerCase();
      parts[head] = [];
    } else if (head) {
      parts[head].push(line);
    }
  }
  const key = Object.keys(parts).find((k) => k.startsWith(start));
  ok(key, `store-listing.md has no "## ${start[0].toUpperCase()}${start.slice(1)}" heading: keep the kit's headings`);
  return parts[key].join('\n').trim();
}

function written(text, what) {
  ok(text, `write the ${what} in store-listing.md`);
  ok(!UNWRITTEN.test(text), `store-listing.md: the ${what} is still the line in CAPITALS: replace it with your own`);
}

// ---------------------------------------------------------------- your project
check('This is an Expo project, with expo-splash-screen and the packages from task 4 installed', () => {
  const deps = { ...packageJson().dependencies };
  for (const name of ['expo', 'react', 'react-native']) {
    ok(deps[name], `package.json does not list ${name}: run node check.mjs in the folder that `
      + 'create-expo-app made, after copying the kit into it');
  }
  const missing = PACKAGES.filter((name) => !deps[name]);
  ok(!missing.length, `not installed yet: ${missing.join(', ')}. Run: npx expo install ${PACKAGES.join(' ')}`);
});

check('The app\'s files are the kit\'s: Daily Ticks, make-icons.mjs and store-listing.md', () => {
  ok(/from\s+['"]\.\/src\/HabitsContext['"]/.test(code('App.js')),
    'App.js does not import ./src/HabitsContext: copy App.js from the kit over the one create-expo-app made');
  for (const file of ['make-icons.mjs', 'store-listing.md', 'src/logic/storage.js', 'src/logic/habits.js',
    'src/screens/HabitListScreen.js', 'src/screens/HabitScreen.js', 'src/screens/SettingsScreen.js']) {
    ok(fileExists(file), `${file} is missing: copy everything from the kit's starter folder`);
  }
});

check('Daily Ticks itself works, as at the end of task 4 (done for you)', async () => {
  const { streak, toggleDone } = await load('./src/logic/habits.js');
  const { savedSummary } = await load('./src/logic/storage.js');
  expect(streak({ done: ['2026-12-06', '2026-12-07'] }, '2026-12-08'), 2, 'streak');
  expect(toggleDone(HABITS, 'h2', '2026-12-08')[1].done, ['2026-12-08'], 'toggleDone');
  expect(savedSummary(HABITS), '2 habits and 2 ticks', 'savedSummary');
});

// ---------------------------------------------------------------- app.json
check('The app has a name of its own and a version number (TODO 1)', () => {
  const app = appConfig();
  ok(typeof app.name === 'string' && app.name.trim(), 'set "name" in app.json: the name under the icon');
  ok(app.name !== app.slug, `"name" is still "${app.name}", the folder name create-expo-app used: write the `
    + 'name people see under the icon, such as "Daily Ticks"');
  ok(app.name.length <= 30, `"name" has ${app.name.length} characters: keep it short, so it fits under the icon`);
  ok(/^\d+\.\d+\.\d+$/.test(String(app.version)), '"version" should be three numbers, such as "1.0.0"');
});

check('The icon is your own: a square PNG, 1024 by 1024 (TODO 2)', () => {
  const file = picture(appConfig().icon, '"icon"');
  const size = pngSize(file);
  expect([size.width, size.height], [1024, 1024], `the size of ${file}`);
});

check('Android\'s adaptive icon has a foreground, a monochrome picture and a colour (TODO 3)', () => {
  const icon = (appConfig().android || {}).adaptiveIcon || {};
  const front = picture(icon.foregroundImage, 'android.adaptiveIcon.foregroundImage');
  const size = pngSize(front);
  ok(size.width === size.height && size.width >= 512, `${front} is ${size.width} by ${size.height}: make it square, `
    + '1024 by 1024');
  const mono = picture(icon.monochromeImage, 'android.adaptiveIcon.monochromeImage');
  const m = pngSize(mono);
  ok(m.width === m.height, `${mono} is ${m.width} by ${m.height}: make it square, like the foreground`);
  ok(COLOUR.test(String(icon.backgroundColor)), 'set android.adaptiveIcon.backgroundColor to a colour such as "#1d7a46"');
});

check('The splash screen is set with expo-splash-screen: a picture, its width and a colour (TODO 4)', () => {
  const app = appConfig();
  const entry = (app.plugins || []).find((p) => (Array.isArray(p) ? p[0] : p) === 'expo-splash-screen');
  ok(entry, 'add ["expo-splash-screen", { "image": ..., "imageWidth": 200, "backgroundColor": ... }] to the '
    + '"plugins" list in app.json');
  const set = Array.isArray(entry) && entry[1] && typeof entry[1] === 'object' ? entry[1] : null;
  ok(set, 'give expo-splash-screen its settings: ["expo-splash-screen", { "image": ..., ... }]');
  pngSize(picture(set.image, 'the splash screen\'s "image"'));
  ok(typeof set.imageWidth === 'number' && set.imageWidth >= 100 && set.imageWidth <= 400,
    '"imageWidth" should be a number such as 200, written without quotes');
  ok(COLOUR.test(String(set.backgroundColor)), 'set the splash screen\'s "backgroundColor" to a colour such as "#1d7a46"');
  ok(!app.splash, 'app.json still has the "splash" part that create-expo-app made: delete it, so that the plugin is '
    + 'the one place that sets the splash screen');
});

check('A package name of your own, in the form Expo and Android accept (TODO 5)', () => {
  const name = (appConfig().android || {}).package;
  ok(typeof name === 'string' && name, 'set android.package in app.json, such as "com.yourname.dailyticks" with your '
    + 'own name');
  ok(/^[a-z][A-Za-z0-9_]*(\.[a-z][A-Za-z0-9_]*)+$/.test(name), `"${name}": use two or more parts joined by dots, `
    + 'each starting with a small letter, with only letters, digits and _ (no spaces or dashes)');
  ok(!/yourname/i.test(name), `"${name}": put your own name in place of yourname`);
});

check('The permissions Daily Ticks never needs are blocked (TODO 6)', () => {
  const android = appConfig().android || {};
  if (android.permissions !== undefined) {
    ok(Array.isArray(android.permissions) && android.permissions.length === 0,
      'Daily Ticks adds no permissions of its own: "permissions": []');
  }
  const blocked = android.blockedPermissions;
  ok(Array.isArray(blocked) && blocked.length >= 3, 'add "blockedPermissions": [ ... ] inside "android", with at '
    + 'least three permissions the app must never have');
  for (const name of blocked) {
    ok(/^android\.permission\.[A-Z][A-Z0-9_]*$/.test(name), `"${name}": write the full name, such as `
      + '"android.permission.CAMERA"');
  }
});

// ---------------------------------------------------------------- eas.json
check('eas.json makes an APK to install for testing, and an AAB for the store (TODO 7)', () => {
  ok(fileExists('eas.json'), 'eas.json is missing: run eas build:configure (the guide shows how), then add the APK '
    + 'setting');
  const build = readJson('eas.json').build || {};
  ok(build.preview, 'eas.json has no "preview" build profile: add one inside "build"');
  expect((build.preview.android || {}).buildType, 'apk', 'build.preview.android.buildType in eas.json');
  ok(build.production, 'keep the "production" build profile: it makes the AAB that Google Play wants');
  ok((build.production.android || {}).buildType !== 'apk', 'leave the production profile making an AAB: take '
    + 'buildType out of it');
});

// ---------------------------------------------------------------- store-listing.md
check('The store listing has a name of 30 characters at most, and a short description of 80 (TODO 8)', () => {
  const name = listing('app name');
  written(name, 'app name');
  ok(!name.includes('\n'), 'the app name should be one line');
  ok(name.length <= 30, `the app name has ${name.length} characters: Google Play allows 30`);
  const short = listing('short description');
  written(short, 'short description');
  ok(!short.includes('\n'), 'the short description should be one line');
  ok(short.length <= 80, `the short description has ${short.length} characters: Google Play allows 80`);
});

check('The full description says what the app does, in 4,000 characters at most (TODO 8)', () => {
  const full = listing('full description');
  written(full, 'full description');
  ok(full.length >= 200, `the full description has ${full.length} characters: write two to four short paragraphs`);
  ok(full.length <= 4000, `the full description has ${full.length} characters: Google Play allows 4,000`);
});

check('Three screenshots, sized as Google Play wants them (TODO 8)', () => {
  const links = [...listing('screenshots').matchAll(/!\[[^\]]*\]\(([^)\s]+)\)/g)].map((m) => decodeURI(m[1]));
  ok(links.length >= 3, `store-listing.md shows ${links.length} screenshots: show three, as ![what it shows](store/...)`);
  const seen = [];
  for (const file of links.slice(0, 3)) {
    const info = imageInfo(file);
    const [small, large] = [Math.min(info.width, info.height), Math.max(info.width, info.height)];
    ok(small >= 320 && large <= 3840, `${file} is ${info.width} by ${info.height}: each side must be 320 to 3,840`);
    ok(large <= small * 2.3, `${file} is ${info.width} by ${info.height}: the long side may be at most 2.3 times the `
      + 'short one, so crop it');
    ok(!info.alpha, `${file} is a PNG with see-through parts (alpha), which Google Play turns down: open it in `
      + 'Paint, save it as JPEG, and change the link');
    const bytes = readFileSync(path.join(HERE, file));
    ok(!seen.some((b) => b.equals(bytes)), `${file} is the same picture as another one: show three different screens`);
    seen.push(bytes);
  }
});

check('store-listing.md has the Google Drive link to the APK, and the build details (do this last)', () => {
  const release = listing('release build');
  ok(/https:\/\/drive\.google\.com\/\S+/.test(release), 'paste the Google Drive link to your APK under "Release '
    + 'build", shared so that anyone with the link can view it');
  written(release, 'release build part');
});

parentPort.postMessage({ type: 'total', n: CHECKS.length });
for (let i = workerData.from; i < CHECKS.length; i += 1) {
  const { name, fn } = CHECKS[i];
  parentPort.postMessage({ type: 'start', i, name });
  let detail = null;
  try {
    await fn();
  } catch (err) {
    detail = describe(err);
  }
  parentPort.postMessage({ type: 'result', i, name, ok: detail === null, detail });
}
parentPort.postMessage({ type: 'done' });
