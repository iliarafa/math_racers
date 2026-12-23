import assert from 'node:assert/strict';
import { test } from 'node:test';

test('Quick Race reads and replaces bests within the selected public board only', async t => {
  const requests: Request[] = [];
  let existing: { id: string; score: number }[] = [];
  t.mock.method(globalThis, 'fetch', async (url: string, init: RequestInit) => {
    const request = new Request(url, init);
    requests.push(request);
    return request.method === 'GET' ? Response.json(existing) : new Response(null, { status: 201 });
  });
  const { getQuickRaceLeaderboard, submitQuickRaceEntry } = await import('./supabase.ts');
  const board = { circuitId: 'spa', operation: 'Division', laps: 40 } as const;
  const entry = {
    ...board, playerId: 'driver', playerName: 'Test', circuitName: 'Spa',
    score: 200, totalTime: 90000, accuracy: 100, mistakes: 0, difficultyAchieved: 'medium', beatBot: true,
  };

  await getQuickRaceLeaderboard(board);
  assert.equal(await submitQuickRaceEntry(entry), 'inserted');
  existing = [{ id: 'result', score: 200 }];
  assert.equal(await submitQuickRaceEntry({ ...entry, score: 150 }), 'kept');
  assert.equal(await submitQuickRaceEntry({ ...entry, score: 250 }), 'updated');

  assert.deepEqual(requests.map(r => r.method), ['GET', 'GET', 'POST', 'GET', 'GET', 'PATCH']);
  for (const [index, request] of requests.entries()) {
    const { pathname, searchParams } = new URL(request.url);
    assert.equal(pathname, '/rest/v1/quick_race_leaderboard');
    if (request.method === 'GET') {
      assert.equal(searchParams.get('player_id'), index === 0 ? null : 'eq.driver');
      assert.equal(searchParams.get('circuit_id'), 'eq.spa');
      assert.equal(searchParams.get('operation'), 'eq.Division');
      assert.equal(searchParams.get('laps'), 'eq.40');
    } else {
      const row = await request.json();
      assert.equal(row.circuit_id, 'spa');
      assert.equal(row.operation, 'Division');
      assert.equal(row.laps, 40);
      if (request.method === 'PATCH') assert.equal(searchParams.get('id'), 'eq.result');
    }
  }
});
