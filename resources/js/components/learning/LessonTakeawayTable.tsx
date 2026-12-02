import { LessonFormattedText } from './LessonFormattedText';
import { lessonTakeawayRows, takeawayLabel } from './lessonTakeawayOrder';

export function LessonTakeawayTable({lesson, labels = {}}: {lesson: Parameters<typeof lessonTakeawayRows>[0]; labels?: Record<string, string>}) {
    const rows = lessonTakeawayRows(lesson).filter(row => row.remember.trim());
    if (!rows.length) return <p className="pm-learn-v3-meta">No key takeaways have been published for this lesson.</p>;
    return <div className="pm-lesson-takeaway-table">
        <table><thead><tr><th scope="col">Type / topic</th><th scope="col">What to remember</th></tr></thead>
            <tbody>{rows.map((row, index) => <tr key={index}>
                <th scope="row"><div className="pm-lesson-takeaway-topic"><span className="pm-lesson-takeaway-type">{takeawayLabel(row.type, labels)}</span>{row.topic?.trim() && <LessonFormattedText text={row.topic}/>}</div></th>
                <td><LessonFormattedText text={row.remember}/></td>
            </tr>)}</tbody>
        </table>
    </div>;
}
