import { LessonFormattedText } from './LessonFormattedText';
import { plainFormattedText } from './readingFormattingRanges';

/** Text written in the rich text editor. Text with no formatting is shown exactly as before. */
export function Formatted({ text }: { text: string | null | undefined }) {
    const value = text ?? '';
    return plainFormattedText(value) === value ? <>{value}</> : <LessonFormattedText text={value} />;
}
