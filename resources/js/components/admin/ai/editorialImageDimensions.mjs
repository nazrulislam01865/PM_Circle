/** @param {string} size */
function parts(size) {
    if (!/^[1-9]\d*[x:][1-9]\d*$/.test(size)) return null;
    const [width, height] = size.split(/[x:]/).map(Number);
    return Number.isSafeInteger(width) && Number.isSafeInteger(height) ? [width, height] : null;
}

/** @param {string} first @param {string} second */
export function sameRatio(first, second) {
    const a = parts(first), b = parts(second);
    return !!a && !!b && a[0] * b[1] === a[1] * b[0];
}

/** @param {string} size @param {{value:string}[]} presets */
export function ratioFor(size, presets) {
    return (presets.find(p => p.value === size) ?? presets.find(p => sameRatio(p.value, size)))?.value ?? 'custom';
}

/**
 * A preset is a ratio, not a fixed resolution. Preserve its exact proportions.
 * Leave an unrepresentable counterpart empty rather than silently rounding it.
 * @param {string} size @param {'width'|'height'} axis @param {string} value @param {string} ratio
 */
export function editDimensions(size, axis, value, ratio) {
    const [width = '', height = ''] = size.split('x');
    const preset = parts(ratio);
    if (!preset) return axis === 'width' ? `${value}x${height}` : `${width}x${value}`;
    // Compute using integer products to avoid fractional floating-point artefacts.
    const numerator = Number(value) * (axis === 'width' ? preset[1] : preset[0]);
    const denominator = axis === 'width' ? preset[0] : preset[1];
    const counterpart = value && numerator > 0 && numerator % denominator === 0 ? String(numerator / denominator) : '';
    return axis === 'width' ? `${value}x${counterpart}` : `${counterpart}x${value}`;
}

/** Pick the nearest valid resolution to the current longest edge, without storing pixels in Master Data.
 * @param {string} ratio @param {string} currentSize @param {string[]} standardSizes
 * @param {boolean} customAllowed @param {(size:string)=>boolean} isValid
 * @returns {string|null}
 */
export function sizeForRatio(ratio, currentSize, standardSizes, customAllowed, isValid) {
    const preset = parts(ratio);
    if (!preset) return null;
    if (sameRatio(currentSize, ratio) && isValid(currentSize)) return currentSize;
    const standard = standardSizes.find(size => sameRatio(size, ratio) && isValid(size));
    if (!customAllowed) return standard ?? null;
    // Ratio values are reduced by the server. Each scale of 16 gives exact pixel multiples.
    const current = parts(currentSize);
    const target = current ? Math.max(...current) : 1536;
    let best = null;
    let bestDistance = Infinity;
    for (let scale = 16; scale * Math.max(...preset) <= 3840; scale += 16) {
        const width = preset[0] * scale, height = preset[1] * scale;
        const candidate = `${width}x${height}`;
        const distance = Math.abs(Math.max(width, height) - target);
        if (distance < bestDistance && isValid(candidate)) {
            best = candidate;
            bestDistance = distance;
        }
    }
    return best ?? standard ?? null;
}
