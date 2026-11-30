import fs from 'node:fs';
import path from 'node:path';
import request from 'supertest';
import { parse } from 'yaml';
import { app } from '../helpers/auth';

const specPath = path.resolve(__dirname, '../../openapi.yaml');
const spec = parse(fs.readFileSync(specPath, 'utf8')) as {
  openapi: string;
  info: { title: string };
  paths: Record<string, Record<string, { responses?: Record<string, unknown> }>>;
};

const REQUIRED_PATHS = [
  '/auth/register',
  '/auth/login',
  '/auth/refresh',
  '/auth/firebase',
  '/auth/me',
  '/content',
  '/content/{id}',
  '/content/{id}/ai/summarize',
  '/ai/runs',
  '/ai/runs/{id}',
  '/tokens/balance',
  '/tokens/history',
  '/tokens/convert',
  '/tokens/withdraw',
  '/tokens/conversions',
  '/media',
  '/media/upload',
  '/media/{id}',
  '/media/{id}/promote',
  '/web3/nonce',
  '/web3/verify-signature',
  '/admin/users',
  '/admin/users/{id}/tokens',
  '/admin/tokens/ledger',
  '/admin/tokens/reconcile',
  '/health/live',
  '/health/ready',
];

describe('OpenAPI contract and docs route', () => {
  it('is a valid OpenAPI 3.1 document that covers every endpoint', () => {
    expect(spec.openapi).toBe('3.1.0');
    expect(spec.info.title).toBeTruthy();

    for (const apiPath of REQUIRED_PATHS) {
      expect(spec.paths[apiPath]).toBeDefined();
    }

    for (const [apiPath, operations] of Object.entries(spec.paths)) {
      for (const [method, operation] of Object.entries(operations)) {
        if (!['get', 'post', 'patch', 'delete', 'put'].includes(method)) continue;
        expect(operation.responses).toBeDefined();
        expect(Object.keys(operation.responses!).length).toBeGreaterThan(0);
        expect(apiPath.startsWith('/')).toBe(true);
      }
    }
  });

  it('serves the raw file and the Swagger UI without authentication', async () => {
    const yaml = await request(app).get('/openapi.yaml');
    expect(yaml.status).toBe(200);
    expect(yaml.text).toContain('openapi: 3.1.0');

    const docs = await request(app).get('/docs/');
    expect([200, 301]).toContain(docs.status);
    expect(docs.text).toContain('swagger-ui');
  });
});
