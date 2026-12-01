// Fabrique la clé de signature de l'appli : english-app.p12 et mot-de-passe.txt
// Usage : node scripts/make-keystore.mjs <dossier de sortie, hors du dépôt>
import { randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve, isAbsolute } from 'node:path';
import { fileURLToPath } from 'node:url';
import forge from 'node-forge';

const out = process.argv[2];
if (!out) {
  console.error('Usage : node scripts/make-keystore.mjs <dossier de sortie>');
  process.exit(1);
}

const repo = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const outDir = resolve(out);
const rel = relative(repo, outDir);
if (rel === '' || (!rel.startsWith('..') && !isAbsolute(rel))) {
  console.error('Refus : le dossier de sortie est dans le dépôt. Choisis un dossier ailleurs.');
  process.exit(1);
}

const p12Path = join(outDir, 'english-app.p12');
const pwPath = join(outDir, 'mot-de-passe.txt');
if (existsSync(p12Path) || existsSync(pwPath)) {
  console.error('Refus : un fichier existe déjà dans ce dossier, rien n\'est écrasé.');
  process.exit(1);
}

const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789';
const bytes = randomBytes(32);
let password = '';
for (const b of bytes) password += alphabet[b % alphabet.length];

const keys = forge.pki.rsa.generateKeyPair({ bits: 2048, e: 0x10001 });
const cert = forge.pki.createCertificate();
cert.publicKey = keys.publicKey;
cert.serialNumber = '01' + forge.util.bytesToHex(forge.random.getBytesSync(8));
cert.validity.notBefore = new Date();
cert.validity.notAfter = new Date();
cert.validity.notAfter.setFullYear(cert.validity.notBefore.getFullYear() + 30);
const attrs = [{ name: 'commonName', value: 'English-app' }];
cert.setSubject(attrs);
cert.setIssuer(attrs);
cert.sign(keys.privateKey, forge.md.sha256.create());

const p12 = forge.pkcs12.toPkcs12Asn1(keys.privateKey, [cert], password, {
  algorithm: '3des',
  friendlyName: 'english',
});
const der = forge.asn1.toDer(p12).getBytes();

mkdirSync(outDir, { recursive: true });
writeFileSync(p12Path, Buffer.from(der, 'binary'), { flag: 'wx' });
writeFileSync(pwPath, password + '\n', { flag: 'wx' });
console.log('Clé écrite dans : ' + outDir);
console.log('Alias : english. Garde une copie de secours : sans cette clé, impossible de mettre l\'appli à jour.');
