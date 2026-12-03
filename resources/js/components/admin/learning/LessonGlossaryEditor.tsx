import { Plus, Trash2 } from 'lucide-react';
import type { GlossaryEntry } from '@/types/learning';

type Props = {
    entries: GlossaryEntry[];
    index: number;
    errors: Record<string, string>;
    disabled?: boolean;
    onChange: (entries: GlossaryEntry[]) => void;
};

export function LessonGlossaryEditor({ entries, index, errors, disabled, onChange }: Props) {
    const prefix = `lessons.${index}.glossary`;
    const patch = (position: number, next: Partial<GlossaryEntry>) =>
        onChange(entries.map((entry, i) => i === position ? { ...entry, ...next } : entry));
    const fieldError = (key: string) => errors[key] && <small id={`${key}-error`} className="pm-admin-error" role="alert" data-course-error={key}>{errors[key]}</small>;

    return <div className="pm-course-admin-repeat-card">
        <div className="pm-course-admin-section-heading">
            <h3 className="pm-admin-subheading">Glossary ({entries.length})</h3>
            <p>Add terms and their meanings. They appear in a table in the lesson.</p>
        </div>
        {entries.map((entry, position) => {
            const key = `${prefix}.${position}`;
            return <div key={position} className="pm-course-admin-repeat-card">
                <div className="pm-course-admin-repeat-card-head">
                    <strong>Term {position + 1}</strong>
                    <button type="button" className="pm-course-admin-remove" disabled={disabled} aria-label={`Remove glossary term ${position + 1}`} onClick={() => onChange(entries.filter((_, i) => i !== position))}><Trash2 size={16}/> Remove</button>
                </div>
                <label className="pm-admin-field"><span>Term</span><input value={entry.term} required maxLength={200} disabled={disabled} aria-invalid={!!errors[`${key}.term`] || undefined} aria-describedby={errors[`${key}.term`] ? `${key}.term-error` : undefined} onChange={event => patch(position, { term: event.target.value })}/>{fieldError(`${key}.term`)}</label>
                <label className="pm-admin-field"><span>Meaning</span><textarea value={entry.meaning} required rows={3} maxLength={10000} disabled={disabled} aria-invalid={!!errors[`${key}.meaning`] || undefined} aria-describedby={errors[`${key}.meaning`] ? `${key}.meaning-error` : undefined} onChange={event => patch(position, { meaning: event.target.value })}/>{fieldError(`${key}.meaning`)}</label>
                {fieldError(key)}
            </div>;
        })}
        {fieldError(prefix)}
        <button type="button" className="pm-admin-button pm-admin-button-quiet" disabled={disabled || entries.length >= 60} onClick={() => onChange([...entries, { term: '', meaning: '' }])}><Plus size={16}/> Add term</button>
    </div>;
}
