// Run from the installation root with the downloaded Google web-client JSON path.
import fs from 'node:fs';
import { randomUUID } from 'node:crypto';
import { parseEnv } from 'node:util';

function installClient(source) {
  if (!source) throw Error('Supply the path to the downloaded Google web client JSON.');
  const client = JSON.parse(fs.readFileSync(source, 'utf8')).web;
  const file = '.env';
  const stat = fs.lstatSync(file);
  if (!stat.isFile() || stat.uid !== process.getuid() || (stat.mode & 0o077)) {
    throw Error('Check private .env ownership and permissions.');
  }
  const original = fs.readFileSync(file, 'utf8');
  const env = parseEnv(original);
  const origin = new URL(env.APP_BASE_URL || 'http://localhost:3000').origin;
  const callback = origin + '/auth/google/callback';
  if (env.GOOGLE_REDIRECT_URI && env.GOOGLE_REDIRECT_URI !== callback) {
    throw Error('The application origin and redirect URI disagree.');
  }
  if (!Array.isArray(client?.redirect_uris) || !client.redirect_uris.includes(callback)) {
    throw Error('Select a Google web client registered for ' + callback);
  }
  if (typeof client.client_id !== 'string' || !/^[A-Za-z0-9._-]+\.apps\.googleusercontent\.com$/.test(client.client_id)
    || typeof client.client_secret !== 'string' || !/^[-_A-Za-z0-9]+$/.test(client.client_secret)) {
    throw Error('The download is missing a usable web client ID or secret.');
  }

  const credentials = {GOOGLE_CLIENT_ID: client.client_id, GOOGLE_CLIENT_SECRET: client.client_secret};
  for (const [key, value] of Object.entries(credentials)) {
    if (env[key] && env[key] !== value) throw Error('Different stored credentials require an authorized rotation.');
  }
  const otherSettings = original.replace(/^(?:export\s+)?GOOGLE_CLIENT_(?:ID|SECRET)\s*=.*(?:\r?\n|$)/gm, '');
  const next = otherSettings.trimEnd() + '\n' + Object.entries(credentials).map(([key, value]) => key + '=' + value).join('\n') + '\n';
  const expected = {...env, ...credentials};
  const updated = parseEnv(next);
  if (Object.keys(expected).length !== Object.keys(updated).length || Object.keys(expected).some(key => expected[key] !== updated[key])) {
    throw Error('Private configuration needs review before editing.');
  }
  const temp = file + '.' + randomUUID() + '.tmp';
  try {
    fs.writeFileSync(temp, next, {flag: 'wx', mode: 0o600, flush: true});
    if (fs.readFileSync(file, 'utf8') !== original) throw Error('Concurrent edit to .env detected. Retry.');
    fs.renameSync(temp, file);
  } finally {
    fs.rmSync(temp, {force: true});
  }
  console.log('Google web-client configuration saved privately. Registered callback matches ' + callback);
}

try {
  installClient(process.argv[2]);
} catch (error) {
  console.error(error instanceof SyntaxError ? 'Invalid Google web client JSON.' : error.message);
  process.exitCode = 1;
}
