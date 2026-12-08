import {test} from 'tap';

import {
	BoundedCache,
	clearRenderCaches,
	createRenderCache,
	getRenderCacheStats,
	toFlatString,
} from '../lib/render-cache.js';

test('records hits and misses and returns stored values', t => {
	const cache = new BoundedCache(4);

	const miss = cache.get('frame');
	t.equal(miss.hit, false);
	t.equal(miss.value, undefined);

	cache.set('frame', {internal: false});
	const hit = cache.get('frame');
	t.equal(hit.hit, true);
	t.strictSame(hit.value, {internal: false});

	const stats = cache.stats();
	t.equal(stats.hits, 1);
	t.equal(stats.misses, 1);
	t.equal(stats.size, 1);
	t.equal(stats.capacity, 4);
	t.equal(stats.hitRate, 0.5);

	t.end();
});

test('evicts the oldest entries once the capacity is exceeded', t => {
	const cache = new BoundedCache(2);

	cache.set('first', 1);
	cache.set('second', 2);
	cache.set('third', 3);

	t.equal(cache.stats().size, 2);
	t.equal(cache.get('first').hit, false);
	t.equal(cache.get('second').value, 2);
	t.equal(cache.get('third').value, 3);

	t.end();
});

test('matches string keys by content, including sliced substrings', t => {
	const parent = 'frame-line-'.repeat(20);
	const slicedKey = parent.slice(10, 40);
	const flatKey = toFlatString(slicedKey);

	const cache = new BoundedCache(4);
	cache.set(slicedKey, 'verdict');

	t.ok(slicedKey === flatKey);
	t.equal(cache.get(flatKey).value, 'verdict');
	t.equal(cache.get(slicedKey).value, 'verdict');

	t.end();
});

test('flattens strings without changing their content', t => {
	t.equal(toFlatString('simple frame line'), 'simple frame line');
	t.equal(toFlatString('a\u{1F600}b'), 'a\u{1F600}b');
	t.equal(toFlatString(''), '');
	t.end();
});

test('registers named caches and can clear them', t => {
	const name = 'unit-test-render-cache';
	const cache = createRenderCache(name, 8);
	cache.set('location', {line: 7});

	const stats = getRenderCacheStats();
	t.equal(stats[name].size, 1);
	t.strictSame(cache.get('location').value, {line: 7});

	clearRenderCaches();
	t.equal(getRenderCacheStats()[name].size, 0);
	t.equal(cache.stats().hits, 0);

	t.end();
});
