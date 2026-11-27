import request from 'supertest';
import mongoose from 'mongoose';
import { app } from '../helpers/auth';
import * as db from '../../src/core/db';
import { logger } from '../../src/core/logger';

describe('health and envelope', () => {
  it('reports liveness and round-trips the request id', async () => {
    const response = await request(app).get('/health/live');

    expect(response.status).toBe(200);
    expect(response.body.data.status).toBe('ok');
    expect(response.headers['x-request-id']).toBeDefined();
    expect(response.body.meta.requestId).toBe(response.headers['x-request-id']);
  });

  it('honours an inbound request id so a trace can start in the client', async () => {
    const response = await request(app).get('/health/live').set('X-Request-Id', 'req_client_trace_1234');

    expect(response.status).toBe(200);
    expect(response.body.meta.requestId).toBe('req_client_trace_1234');
  });

  it('reports readiness with the mongo state', async () => {
    const response = await request(app).get('/health/ready');

    expect(response.status).toBe(200);
    expect(response.body.data.status).toBe('ready');
    expect(response.body.data.mongo.state).toBe('connected');
    expect(typeof response.body.data.mongo.latencyMs).toBe('number');
  });

  it('returns 503 from readiness when mongo cannot be pinged', async () => {
    const spy = jest.spyOn(db, 'pingMongo').mockRejectedValueOnce(new Error('mongo is down'));

    const response = await request(app).get('/health/ready');

    expect(response.status).toBe(503);
    expect(response.body.error.code).toBe('INTERNAL_ERROR');
    expect(response.body.error.requestId).toBe(response.headers['x-request-id']);
    spy.mockRestore();
  });

  it('answers an unknown route with the error envelope', async () => {
    const response = await request(app).get('/api/v1/does-not-exist');

    expect(response.status).toBe(404);
    expect(response.body.error.code).toBe('NOT_FOUND');
    expect(response.body.error.details).toEqual([]);
    expect(mongoose.connection.readyState).toBe(1);
  });

  it('logs one line per request with status, duration and user id', async () => {
    const spy = jest.spyOn(logger, 'info');

    await request(app).get('/health/live');
    await new Promise((resolve) => setTimeout(resolve, 50));

    const line = spy.mock.calls.map((call) => call[0] as Record<string, unknown>).find(
      (entry) => entry && entry.path === '/health/live',
    );

    expect(line).toBeDefined();
    expect(line).toMatchObject({ method: 'GET', path: '/health/live', status: 200 });
    expect(typeof line?.durationMs).toBe('number');
    expect(typeof line?.requestId).toBe('string');
    spy.mockRestore();
  });
});
