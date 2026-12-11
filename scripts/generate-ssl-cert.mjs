// Genera un certificado SSL autofirmado para desarrollo local (https://localhost:4200).
// Uso: npm run ssl:cert   (lo llama automaticamente `npm run start:ssl`)
// Requiere OpenSSL (incluido en Git for Windows, macOS y Linux).
import { existsSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const dir = join(root, 'ssl');
const cert = join(dir, 'localhost.crt');
const key = join(dir, 'localhost.key');

if (existsSync(cert) && existsSync(key) && !process.argv.includes('--force')) {
  console.log('Certificado SSL local ya existe en ssl/ (usa --force para regenerarlo)');
  process.exit(0);
}

mkdirSync(dir, { recursive: true });
const conf = join(dir, 'openssl-localhost.cnf');
writeFileSync(
  conf,
  `[req]
distinguished_name = dn
x509_extensions = v3
prompt = no
[dn]
CN = localhost
O = zS WoodStore (desarrollo)
[v3]
subjectAltName = DNS:localhost,IP:127.0.0.1,IP:::1
keyUsage = critical, digitalSignature, keyEncipherment
extendedKeyUsage = serverAuth
basicConstraints = critical, CA:false
`
);

try {
  execFileSync(
    'openssl',
    ['req', '-x509', '-newkey', 'rsa:2048', '-sha256', '-days', '825', '-nodes',
     '-keyout', key, '-out', cert, '-config', conf],
    { stdio: 'inherit' }
  );
} catch {
  console.error('No se encontro OpenSSL. Instala Git for Windows u OpenSSL y vuelve a intentar.');
  process.exit(1);
} finally {
  rmSync(conf, { force: true });
}

console.log(`Certificado creado:\n  ${cert}\n  ${key}`);
console.log('Para quitar el aviso del navegador, importa ssl/localhost.crt como certificado de confianza (ver SEGURIDAD.md).');
