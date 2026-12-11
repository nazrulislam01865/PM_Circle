import { applicationUrl } from '@/lib/application-url';
import { useId, useState, type FormEvent } from 'react';
import { router } from '@inertiajs/react';
import { Globe, LockKeyhole, Users } from 'lucide-react';
import ProfileController from '@/actions/App/Http/Controllers/Settings/ProfileController';
import { ProfileInput } from './ProfileEditorPrototype';
import type { ProfilePrivacyAudience } from './ProfilePrivacyTab';
import { alignedBasic, alignedCollectionPayload, alignedCollections, alignedDefinitions, type Field, type ProfileData, type RowData, type Value } from './profileResumeFields';
import { resumeBasicFields } from './resumeFieldSchema';

export type InlineSection = 'basic' | 'summary' | typeof alignedCollections[number];
export type InlinePrivacy = Record<string, ProfilePrivacyAudience>;
type InlinePayload = { [key: string]: Value | InlinePayload | InlinePayload[] | number[] };

const sectionPrivacy: Record<InlineSection, string[]> = {
    basic: ['full_name', 'professional_headline', 'current_job_title', 'city', 'country', 'portfolio_and_links'],
    summary: ['professional_summary'], educations: ['education'], experiences: ['experience'],
    research: ['research_work'], projects: ['selected_projects'], skill_groups: ['core_skills'],
    awards: ['awards_and_honours'], interests: ['interests'], languages: ['languages'], certifications: ['certifications_and_licences'],
};
const audienceOptions = [
    { value: 'public', label: 'Public', icon: Globe },
    { value: 'community', label: 'Community', icon: Users },
    { value: 'private', label: 'Only myself', icon: LockKeyhole },
] as const;

function sectionAudience(section: InlineSection, privacy: InlinePrivacy): ProfilePrivacyAudience | '' {
    const values = sectionPrivacy[section].map(key => privacy[key] ?? 'community');
    return values.every(value => value === values[0]) ? values[0] : '';
}

export function ProfileInlineVisibility({ section, privacy }: { section: InlineSection; privacy: InlinePrivacy }) {
    const option = audienceOptions.find(item => item.value === sectionAudience(section, privacy));
    const Icon = option?.icon ?? Users;
    return <span className="pm-inline-visibility" title="Subject to your overall profile audience">
        <Icon size={18} aria-hidden="true" /> {option?.label ?? 'Mixed visibility'}
    </span>;
}

const basicFields: Field[] = resumeBasicFields.map(([key, label]) => ({
    key, label, required: ['name', 'email', 'phone'].includes(key),
    type: key === 'email' ? 'email' : key === 'phone' ? 'tel' : 'text',
    maxLength: key === 'role' ? 80 : key === 'headline' ? 180 : key === 'location' ? 241 : key === 'phone' ? 32 : 255,
}));
const summaryField: Field = { key: 'about', label: 'Summary', type: 'textarea', full: true, maxLength: 2000 };
const relational = ['experiences', 'projects', 'educations', 'certifications'];

function blankRow(section: typeof alignedCollections[number]): RowData {
    return Object.fromEntries(alignedDefinitions[section].fields.map(field => [field.key, '']));
}

export function ProfileInlineEditor({ section, profile, privacy, rows: initialRows = [], onClose }: {
    section: InlineSection;
    profile: ProfileData;
    privacy: InlinePrivacy;
    rows?: RowData[];
    onClose: () => void;
}) {
    const uid = useId();
    const collection = section !== 'basic' && section !== 'summary' ? section : null;
    const definition = collection ? alignedDefinitions[collection] : null;
    const originalBasic = alignedBasic(profile);
    const [basic, setBasic] = useState<RowData>(originalBasic);
    const [rows, setRows] = useState<RowData[]>(() => collection && !initialRows.length ? [blankRow(collection)] : initialRows);
    const [audience, setAudience] = useState(() => sectionAudience(section, privacy));
    const [saving, setSaving] = useState(false);
    const [errors, setErrors] = useState<Record<string, string>>({});
    const changeBasic = (key: string, value: string | boolean) => setBasic(current => ({ ...current, [key]: value }));
    const changeRow = (index: number, key: string, value: string | boolean) => setRows(current => current.map((row, position) => position === index ? { ...row, [key]: value } : row));

    const save = (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        if (saving) return;
        const visibility = audience && audience !== sectionAudience(section, privacy)
            ? Object.fromEntries(sectionPrivacy[section].map(key => [key, audience])) : undefined;
        const payload: InlinePayload = { tab: 'overview' };
        if (visibility) payload.field_visibility = visibility;
        if (section === 'basic' && basicFields.some(field => basic[field.key] !== originalBasic[field.key as keyof typeof originalBasic])) {
            const location = String(basic.location ?? '').trim();
            const [city, ...countryParts] = location.split(',').map(part => part.trim());
            const changedLocation = location !== originalBasic.location;
            const linkedin = String(basic.linkedin ?? '').trim();
            const linkedinUrl = /^[a-zA-Z0-9_-]+$/.test(linkedin) ? `https://www.linkedin.com/in/${linkedin}` : linkedin;
            Object.assign(payload, {
                name: basic.name, email: basic.email, phone: basic.phone, headline: basic.headline, role: basic.role,
                ...(changedLocation ? { city, country: countryParts.join(', ') } : {}), linkedin_url: linkedinUrl,
                editor_details: { resume_aligned: true, portfolio: basic.portfolio, github: basic.github,
                    ...(changedLocation ? { display_location: location } : {}) },
            });
        } else if (section === 'summary' && basic.about !== originalBasic.about) {
            payload.about = basic.about;
        } else if (collection) {
            // The initial empty form can save privacy without creating an empty record.
            const effectiveRows = !initialRows.length && rows.length === 1 && Object.values(rows[0]).every(value => !String(value ?? '').trim()) ? [] : rows;
            const records = alignedCollectionPayload(collection, effectiveRows);
            if (JSON.stringify(records) !== JSON.stringify(alignedCollectionPayload(collection, initialRows))) {
                payload.editor_details = { resume_aligned: true, records: { [collection]: records } };
                if (relational.includes(collection)) {
                    const remaining = new Set(effectiveRows.map(row => row.id));
                    const removed = initialRows.flatMap(row => row.id != null && !remaining.has(row.id) ? [row.id] : []);
                    if (removed.length) payload.removed_entries = { [collection]: removed };
                }
            }
        }
        if (Object.keys(payload).length === 1) { onClose(); return; }
        setSaving(true);
        setErrors({});
        router.patch(applicationUrl(ProfileController.update.url()), payload, {
            preserveScroll: true,
            onSuccess: onClose,
            onError: next => setErrors(next),
            onFinish: () => setSaving(false),
        });
    };

    // The research prototype presents its three primary inputs; existing research
    // metadata remains in the draft and is still editable in the full profile editor.
    const fields = section === 'research' ? [
        { ...definition!.fields.find(field => field.key === 'title')!, placeholder: 'Enter research title' },
        definition!.fields.find(field => field.key === 'publication_url')!,
        { ...definition!.fields.find(field => field.key === 'description')!, label: 'Description', placeholder: 'Provide a short description of your research work (e.g. topic, objective, key findings).' },
    ] : definition?.fields ?? [];
    return <form className="pm-inline-editor" onSubmit={save} noValidate>
        <fieldset className="pm-inline-fields" disabled={saving}>
            {section === 'basic' || section === 'summary' ? <div className="pm-prototype-fields">
                {(section === 'basic' ? basicFields : [summaryField]).map(field => <ProfileInput key={field.key} id={`${uid}-${field.key}`} field={field} value={basic[field.key]}
                    error={errors[field.key] || errors[`editor_details.${field.key}`] || (field.key === 'linkedin' ? errors.linkedin_url : field.key === 'location' ? errors.city || errors.country || errors['editor_details.display_location'] : undefined)}
                    disabled={saving} onChange={value => changeBasic(field.key, value)} />)}
            </div> : collection && definition && <>
                {rows.map((row, index) => <div className="pm-inline-entry" key={row.id ?? `draft-${index}`}>
                    {rows.length > 1 && <div className="pm-prototype-entry-head"><h4>{String(row[definition.titleField] || `${definition.itemTitle} ${index + 1}`)}</h4></div>}
                    <div className="pm-prototype-fields">
                        {fields.map(field => <ProfileInput key={field.key} id={`${uid}-${index}-${field.key}`} field={field} value={row[field.key]} disabled={saving}
                            error={errors[`editor_details.records.${collection}.${index}.${field.key}`]}
                            onChange={value => changeRow(index, field.key, value)} />)}
                    </div>
                    {(initialRows.length > 0 || rows.length > 1) && <button type="button" className="pm-prototype-remove" onClick={() => { setRows(current => current.filter((_, position) => position !== index)); setErrors({}); }} aria-label={`Remove ${definition.itemTitle} ${index + 1}`}>Remove</button>}
                </div>)}
                <button type="button" className="pm-btn-ghost pm-inline-add" disabled={rows.length >= (collection === 'languages' ? 20 : 40)} onClick={() => setRows(current => [...current, blankRow(collection)])}>+ {definition.addLabel}</button>
            </>}
        </fieldset>
        <fieldset className="pm-inline-privacy" disabled={saving}>
            <legend className="pm-label">Visibility</legend>
            <div className="pm-inline-radio-options">
                {audienceOptions.map(option => <label key={option.value} className="pm-inline-radio">
                    <input type="radio" name={`${uid}-visibility`} value={option.value} checked={audience === option.value} onChange={() => setAudience(option.value)} /> {option.label}
                </label>)}
            </div>
            {section === 'basic' && <p className="pm-inline-privacy-note">Applies to the name, role, headline, location and professional links. Email and phone remain private on member profiles.</p>}
            {audience === '' && <p className="pm-inline-privacy-note">Existing field choices differ. Select an audience only to change them together.</p>}
        </fieldset>
        {Object.keys(errors).length > 0 && <p className="pm-profile-error" role="alert">{Object.values(errors)[0]}</p>}
        <div className="pm-inline-actions">
            <button type="button" className="pm-btn-ghost" disabled={saving} onClick={onClose}>Cancel</button>
            <button type="submit" className="pm-btn pm-btn-primary" disabled={saving}>{saving ? 'Saving...' : 'Save changes'}</button>
        </div>
    </form>;
}
