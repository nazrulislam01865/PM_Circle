import { plainFormattedText } from './readingFormattingRanges.ts';

/**
 * The editor escapes every * and [ it saves. Where a line reads the same without those backslashes, they are
 * dropped, so text with no formatting is stored exactly as it was typed and stays readable everywhere.
 */
export function tidyFormattedText(value: string): string {
    return value
        .split('\n')
        .map((line) => {
            const bare = line.replace(/\\([*[])/g, '$1');
            return bare !== line && plainFormattedText(bare) === plainFormattedText(line) ? bare : line;
        })
        .join('\n');
}
