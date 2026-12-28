// Signs an unsigned bundle from CI with the local Play upload key.
// node scripts/sign-bundle.mjs <unsigned.aab> <signed.aab>
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, rmSync } from 'node:fs';
import { join, resolve } from 'node:path';

const [input, output] = process.argv.slice(2);
if (!input || !output || resolve(input) === resolve(output)) throw new Error('usage: sign-bundle.mjs <unsigned.aab> <signed.aab>');
if (existsSync(output)) throw new Error(`${output} already exists`);

const dir = join(import.meta.dirname, '../.keystore');
const props = Object.fromEntries(
  readFileSync(join(dir, 'release-signing.properties'), 'utf8').split(/\r?\n/)
    .filter((l) => /^[^#!].*=/.test(l))
    .map((l) => [l.slice(0, l.indexOf('=')).trim(), l.slice(l.indexOf('=') + 1).trim()]),
);
const bin = process.env.JAVA_HOME ? join(process.env.JAVA_HOME, 'bin', 'jarsigner') : 'jarsigner';
// Passwords go through the environment, never the command line. jarsigner's output is not echoed.
const env = { ...process.env, PN_STORE: props.storePassword, PN_KEY: props.keyPassword };
const run = (args) => spawnSync(bin, args, { env, encoding: 'utf8' });

const signed = run(['-keystore', resolve(dir, props.keystorePath), '-storepass:env', 'PN_STORE', '-keypass:env', 'PN_KEY',
  '-sigalg', 'SHA256withRSA', '-digestalg', 'SHA-256', '-signedjar', output, input, props.keyAlias]);
const verified = signed.status === 0 && run(['-verify', output]);
if (!verified || verified.status !== 0 || !verified.stdout.includes('jar verified')) {
  rmSync(output, { force: true });
  throw new Error(`signing failed (jarsigner ${signed.error?.code ?? signed.status})`);
}
console.log('signed and verified');
