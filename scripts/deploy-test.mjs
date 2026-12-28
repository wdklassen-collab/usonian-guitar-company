import { readFile, writeFile } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
const path = 'dist/server/wrangler.json';
const config = JSON.parse(await readFile(path, 'utf8'));
if (config.name !== 'usonian-guitar-test' || config.vars?.USONIAN_TEST_SITE !== '1') throw new Error('Refusing deployment: build with USONIAN_TEST_SITE=1 first.');
config.routes = [{ pattern: 'test.usonianguitar.com', custom_domain: true }];
config.workers_dev = true;
const databaseId = process.env.USONIAN_TEST_SHOP_DB_ID;
if (databaseId) {
  if (!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(databaseId)) {
    throw new Error('USONIAN_TEST_SHOP_DB_ID must be the test database UUID.');
  }
  config.d1_databases = [{
    binding: 'SHOP_DB',
    database_name: 'usonian-guitar-test-shop',
    database_id: databaseId,
  }];
  config.r2_buckets = [{ binding: 'SHOP_MEDIA', bucket_name: 'usonian-guitar-test-shop-media' }];
}
config.vars.RUST_API_URL = 'https://usonian-luthier-api-preview.wdklassen.workers.dev';
await writeFile(path, JSON.stringify(config, null, 2));
if (databaseId) {
  const migrate = spawnSync('npx', [
    'wrangler', 'd1', 'execute', 'SHOP_DB', '--remote', '--config', path, '--file', 'storefront/schema.sql', '--yes',
  ], { stdio: 'inherit' });
  if (migrate.status !== 0) process.exit(migrate.status ?? 1);
}
const result = spawnSync('npx', ['wrangler', 'deploy', '--config', path], { stdio: 'inherit' });
process.exit(result.status ?? 1);
