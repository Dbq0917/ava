import {fileURLToPath} from 'node:url';

import StackUtils from 'stack-utils';

import {createRenderCache} from '../render-cache.js';

const internalDirectories = [
	new URL('../', import.meta.url),
	new URL('../../entrypoints/', import.meta.url),
];
const internalPaths = internalDirectories.flatMap(directory => [
	directory.href,
	fileURLToPath(directory).replaceAll('\\', '/'),
]).map(directory => directory.replaceAll(/[$()*+.?[\\\]^{|}]/g, String.raw`\$&`));

const internalRules = [
	new RegExp(String.raw`(?:\(|\s)(?:${internalPaths.join('|')})[^\n]+:\d+:\d+\)?$`),
	...StackUtils.nodeInternals(),
];

// Thousands of failures share the same frames. The internal-frame test runs a
// long list of anchored regular expressions per raw frame line, so memoize the
// aggregate verdict per line. The matcher is still passed to StackUtils, which
// applies it exactly as before (including its own ignored-package regex).
const rawFrameFilterCache = createRenderCache('stack-frame-filter', 20_000);
const memoizedInternalMatcher = {
	test(line) {
		const cached = rawFrameFilterCache.get(line);
		if (cached.hit) {
			return cached.value;
		}

		const isInternal = internalRules.some(rule => rule.test(line));
		rawFrameFilterCache.set(line, isInternal);
		return isInternal;
	},
};

const stackUtils = new StackUtils({
	ignoredPackages: [
		'@ava/typescript',
		'ava',
	],
	internals: [
		memoizedInternalMatcher,
	],
});

/*
 * Given a string value of the format generated for the `stack` property of a
 * V8 error object, return a string that contains only stack frame information
 * for frames that have relevance to the consumer.
 *
 * For example, given the following string value:
 *
 * ```
 * Error
 *     at inner (/home/ava/ex.js:7:12)
 *     at /home/ava/ex.js:12:5
 *     at outer (/home/ava/ex.js:13:4)
 *     at Object.<anonymous> (/home/ava/ex.js:14:3)
 *     at Module._compile (module.js:570:32)
 *     at Object.Module._extensions..js (module.js:579:10)
 *     at Module.load (module.js:487:32)
 *     at tryModuleLoad (module.js:446:12)
 *     at Function.Module._load (module.js:438:3)
 *     at Module.runMain (module.js:604:10)
 * ```
 *
 * ...this function returns the following string value:
 *
 * ```
 * inner (/home/ava/ex.js:7:12)
 * /home/ava/ex.js:12:5
 * outer (/home/ava/ex.js:13:4)
 * Object.<anonymous> (/home/ava/ex.js:14:3)
 * Module._compile (module.js:570:32)
 * Object.Module._extensions..js (module.js:579:10)
 * Module.load (module.js:487:32)
 * tryModuleLoad (module.js:446:12)
 * Function.Module._load (module.js:438:3)
 * Module.runMain (module.js:604:10)
 * ```
 */
export default function beautifyStack(stack) {
	if (!stack) {
		return [];
	}

	return stackUtils.clean(stack)
		.trim()
		.split('\n')
		.map(line => line.trim())
		.filter(line => line !== '');
}
