// Process-local memoization for the failure-rendering pipeline.
//
// A large failure batch reuses the same stack frames, source locations and
// project paths across thousands of assertions. The caches below store pure
// derivations of their inputs (parsed classifications, excerpt models and
// relative paths), so rendered output is identical to the uncached path.
//
// Every cache is bounded with insertion-order eviction: the staging memory
// stays flat even when a run contains tens of thousands of distinct failures.

const registry = new Map();

// V8 can represent substrings (e.g. lines produced by split/slice) as sliced
// strings that keep the whole parent string alive. Cache entries must only
// retain their own characters, otherwise a cache of excerpt lines would pin
// every source file it has read.
export function toFlatString(value) {
	return value.split('').join('');
}

export class BoundedCache {
	constructor(capacity) {
		this.capacity = capacity;
		this.map = new Map();
		this.hits = 0;
		this.misses = 0;
	}

	get(key) {
		if (this.map.has(key)) {
			this.hits += 1;
			return {hit: true, value: this.map.get(key)};
		}

		this.misses += 1;
		return {hit: false, value: undefined};
	}

	set(key, value) {
		const storedKey = typeof key === 'string' ? toFlatString(key) : key;
		this.map.set(storedKey, value);

		if (this.map.size <= this.capacity) {
			return;
		}

		const oldestKey = this.map.keys().next().value;
		this.map.delete(oldestKey);
	}

	clear() {
		this.map.clear();
		this.hits = 0;
		this.misses = 0;
	}

	stats() {
		return {
			size: this.map.size,
			capacity: this.capacity,
			hits: this.hits,
			misses: this.misses,
			hitRate: this.hits + this.misses === 0 ? 1 : this.hits / (this.hits + this.misses),
		};
	}
}

export function createRenderCache(name, capacity) {
	const cache = new BoundedCache(capacity);
	registry.set(name, cache);
	return cache;
}

export function getRenderCacheStats() {
	const stats = {};
	for (const [name, cache] of registry) {
		stats[name] = cache.stats();
	}

	return stats;
}

export function clearRenderCaches() {
	for (const cache of registry.values()) {
		cache.clear();
	}
}
