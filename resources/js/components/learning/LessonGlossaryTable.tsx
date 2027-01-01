import { Formatted } from '@/components/learning/Formatted';
import type { GlossaryEntry } from '@/types/learning';

export function LessonGlossaryTable({ entries }: { entries: GlossaryEntry[] }) {
    if (!entries.length) return null;

    return <div className="pm-lesson-takeaway-table pm-lesson-glossary-table">
        <table aria-label="Glossary">
            <thead><tr><th scope="col">Term</th><th scope="col">Meaning</th></tr></thead>
            <tbody>{entries.map((entry, index) => <tr key={index}>
                <th scope="row">{entry.term}</th>
                <td><Formatted text={entry.meaning}/></td>
            </tr>)}</tbody>
        </table>
    </div>;
}
