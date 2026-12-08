import fs from 'node:fs';

import truncate from 'cli-truncate';
import codeExcerpt from 'code-excerpt';

import {chalk} from './chalk.js';
import {createRenderCache, toFlatString} from './render-cache.js';

const formatLineNumber = (lineNumber, maxLineNumber) =>
	' '.repeat(Math.max(0, String(maxLineNumber).length - String(lineNumber).length)) + lineNumber;

// The excerpt model (line numbers, truncated values and shared width) is the
// expensive part: it reads the source file and runs the excerpt/tab expansion.
// It is cached per location and width, validated against the file mtime so
// watch-mode edits are still picked up. A `null` model means the file could
// not be read or produced no excerpt, and is cached as well.
const excerptModelCache = createRenderCache('code-excerpt', 4096);

function buildExcerptModel(file, line, maxWidth) {
	let contents;
	try {
		contents = fs.readFileSync(new URL(file), 'utf8');
	} catch {
		return null;
	}

	const excerpt = codeExcerpt(contents, line, {around: 1});
	if (!excerpt) {
		return null;
	}

	const lines = excerpt.map(item => ({
		line: item.line,
		value: toFlatString(truncate(item.value, maxWidth - String(line).length - 5)),
	}));

	return {
		lines,
		extendedWidth: Math.max(...lines.map(item => item.value.length)),
	};
}

export default function excerptCode(source, options = {}) {
	if (!source.isWithinProject || source.isDependency) {
		return null;
	}

	const {file, line} = source;
	const maxWidth = (options.maxWidth ?? 0) || 80;

	let mtimeMs = 0;
	try {
		mtimeMs = fs.statSync(new URL(file)).mtimeMs;
	} catch {
		return null;
	}

	const cacheKey = `${file}\u{0}${line}\u{0}${maxWidth}`;
	const cached = excerptModelCache.get(cacheKey);
	let model;
	if (cached.hit && cached.value.mtimeMs === mtimeMs) {
		model = cached.value.model;
	} else {
		model = buildExcerptModel(file, line, maxWidth);
		excerptModelCache.set(cacheKey, {mtimeMs, model});
	}

	if (model === null) {
		return null;
	}

	const {lines, extendedWidth} = model;

	return lines
		.map(item => {
			const isErrorSource = item.line === line;

			const lineNumber = formatLineNumber(item.line, line) + ':';
			const coloredLineNumber = isErrorSource ? lineNumber : chalk.grey(lineNumber);
			const result = ` ${coloredLineNumber} ${item.value.padEnd(extendedWidth)}`;

			return isErrorSource ? chalk.bgRed.bold(result) : result;
		})
		.join('\n');
}
