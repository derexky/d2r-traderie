// Run after a build: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { AlertsService } from './alerts.service.js';

test('queryStats groups by Taiwan date and merges query casing', () => {
  process.env.DB_PATH = ':memory:';
  const svc = new AlertsService({} as any);
  svc.onModuleInit();
  const u1 = 'U' + '1'.repeat(32), u2 = 'U' + '2'.repeat(32);
  svc.saveQuery(u1, '/p ber');
  svc.saveQuery(u1, '/p BER');
  svc.saveQuery(u2, '/l');
  // 20:00 UTC is already the next day in Taiwan
  (svc as any).db.exec("UPDATE linebot_queries SET created_time = datetime('now', '-10 days', 'start of day', '+20 hours') WHERE query_text = '/l'");
  const { daily, top } = svc.queryStats();
  assert.equal(daily.reduce((n, d) => n + d.query_count, 0), 3);
  assert.deepEqual({ ...top[0] }, { query_text: '/p ber', query_count: 2 });
  const lDay = (svc as any).db.prepare("SELECT date('now', '-9 days') AS d").get().d;
  assert.ok(daily.some((d) => d.stat_date === lDay && d.user_count === 1));
});
