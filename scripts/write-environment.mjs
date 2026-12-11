import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const target = join(root, 'src', 'environments', 'environment.production.ts');
const supabaseUrl = process.env.SUPABASE_URL;
const supabasePublishableKey = process.env.SUPABASE_PUBLISHABLE_KEY;

if (!supabaseUrl || !supabasePublishableKey) {
  console.log('Using committed src/environments/environment.production.ts');
  process.exit(0);
}

mkdirSync(dirname(target), { recursive: true });
writeFileSync(
  target,
  `export const environment = {
  production: true,
  supabaseUrl: '${supabaseUrl}',
  supabasePublishableKey: '${supabasePublishableKey}'
};
`
);

console.log('Wrote src/environments/environment.production.ts');
