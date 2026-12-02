import { Plus, Trash2, ArrowUp, ArrowDown } from 'lucide-react';
import { AdminChoice } from '@/components/admin/AdminChoice';
import { LessonFormatField } from './LessonFormatField';
import { lessonTakeawayRows, takeawayLabel } from '@/components/learning/lessonTakeawayOrder';
import type { TakeawayRow } from '@/types/learning';

type Props = {
    lesson: Parameters<typeof lessonTakeawayRows>[0]; index: number; courseId?: number;
    errors: Record<string, string>; disabled?: boolean; types: {value:string;label:string}[];
    onChange: (update: (rows: TakeawayRow[]) => TakeawayRow[]) => void;
    onUploadBusyChange?: (id: string, busy: boolean) => void;
};

export function LessonTakeawayEditor({lesson, index, courseId, errors, disabled, types, onChange, onUploadBusyChange}: Props) {
    const rows = lessonTakeawayRows(lesson);
    const prefix = `lessons.${index}.takeaway_rows`;
    const patch = (position: number, next: Partial<TakeawayRow>) => onChange(current => current.map((row, i) => i === position ? {...row, ...next} : row));
    const move = (position: number, offset: number) => {
        const next = [...rows];
        [next[position], next[position + offset]] = [next[position + offset], next[position]];
        onChange(() => next);
    };
    return <div className="pm-course-admin-repeat-card">
        <h3 className="pm-admin-subheading">Key takeaways</h3>
        {rows.map((row, position) => {
            const key = `${prefix}.${position}`;
            const options = types.some(option => option.value === row.type) ? types : [...types, {value:row.type, label:`${takeawayLabel(row.type)} (inactive)`}];
            return <div className="pm-course-admin-repeat-card" key={position}>
                <div className="pm-course-admin-repeat-card-head">
                    <strong>Takeaway {position + 1}</strong>
                    <div className="pm-course-admin-row-actions">
                        <button type="button" className="pm-admin-button" title="Move up" aria-label={`Move takeaway ${position + 1} up`} disabled={disabled || position === 0} onClick={() => move(position, -1)}><ArrowUp size={16}/></button>
                        <button type="button" className="pm-admin-button" title="Move down" aria-label={`Move takeaway ${position + 1} down`} disabled={disabled || position === rows.length - 1} onClick={() => move(position, 1)}><ArrowDown size={16}/></button>
                        <button type="button" className="pm-course-admin-remove" disabled={disabled} onClick={() => onChange(current => current.filter((_, i) => i !== position))}><Trash2 size={16}/> Remove</button>
                    </div>
                </div>
                <AdminChoice id={`takeaway-${index}-${position}`} label="Type" value={row.type} options={options} disabled={disabled} onChange={type => patch(position, {type})} error={errors[`${key}.type`]} errorKey={`${key}.type`}/>
                <div className="pm-course-admin-fields">
                    <LessonFormatField label="Topic / idea (optional)" value={row.topic ?? ''} maxLength={10000} rows={3} courseId={courseId} onUploadBusyChange={onUploadBusyChange} onChange={topic => patch(position, {topic})} error={errors[`${key}.topic`]} errorKey={`${key}.topic`}/>
                    <LessonFormatField label="What to remember" value={row.remember} maxLength={10000} rows={3} courseId={courseId} onUploadBusyChange={onUploadBusyChange} onChange={remember => patch(position, {remember})} error={errors[`${key}.remember`]} errorKey={`${key}.remember`}/>
                </div>
            </div>;
        })}
        {errors[prefix] && <small className="pm-admin-error" role="alert" data-course-error={prefix}>{errors[prefix]}</small>}
        <button type="button" className="pm-admin-button" disabled={disabled || rows.length >= 40 || !types.length} onClick={() => {if (types[0]) onChange(current => [...current, {type:types[0].value, topic:'', remember:''}]);}}><Plus size={16}/> Add takeaway</button>
    </div>;
}
