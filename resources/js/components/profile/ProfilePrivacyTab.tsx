import { applicationUrl } from '@/lib/application-url';
import { useState, type ReactNode } from 'react';
import { router } from '@inertiajs/react';
import { PMDropdown } from '@/components/pm/PMDropdown';

export type ProfilePrivacyAudience = 'public' | 'community' | 'private';
export type ProfilePrivacyFieldGroup = {
    title: string;
    fields: Array<{ key: string; label: string }>;
};

export type ProfileGlobalVisibility = 'public' | 'members_only' | 'private';

type Props = {
    groups: ProfilePrivacyFieldGroup[];
    initialVisibility: Record<string, ProfilePrivacyAudience>;
    globalVisibility: string;
};

const audienceOptions: Array<{ value: ProfilePrivacyAudience; label: string }> = [
    { value: 'public', label: 'Public' },
    { value: 'community', label: 'Community only' },
    { value: 'private', label: 'Only me' },
];

function VisibilityFields({
    group, choices, disabled, onChange, centralized = false,
}: {
    centralized?: boolean;
    group: ProfilePrivacyFieldGroup;
    choices: Record<string, ProfilePrivacyAudience>;
    disabled: boolean;
    onChange: (key: string, audience: ProfilePrivacyAudience) => void;
}) {
    return <fieldset className="pm-privacy-fieldset" disabled={disabled}>
        <legend className="pm-privacy-legend">{group.title}</legend>
        {group.fields.map((field) => <div className="pm-privacy-field-row" key={field.key}>
            <label htmlFor={`privacy-${field.key}`} className="pm-privacy-field-label">{field.label}</label>
            {centralized ? <PMDropdown id={`privacy-${field.key}`} value={choices[field.key] ?? 'community'} options={audienceOptions} placeholder="Choose visibility" required disabled={disabled} className="pm-privacy-select" aria-label={field.label} onValueChange={value => onChange(field.key, value as ProfilePrivacyAudience)}/> : <select
                id={`privacy-${field.key}`}
                className="pm-select pm-privacy-select"
                value={choices[field.key] ?? 'community'}
                onChange={(event) => onChange(field.key, event.target.value as ProfilePrivacyAudience)}
            >
                {audienceOptions.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
            </select>}
        </div>)}
    </fieldset>;
}

/** Shared privacy fields for both profile and account settings. */
export function ProfilePrivacyEditor({ groups, choices, globalVisibility, disabled, onChange, onGlobalChange, children, centralized = true }: {
    groups: ProfilePrivacyFieldGroup[];
    choices: Record<string, ProfilePrivacyAudience>;
    globalVisibility: string;
    disabled: boolean;
    onChange: (key: string, audience: ProfilePrivacyAudience) => void;
    onGlobalChange: (value: ProfileGlobalVisibility) => void;
    children?: ReactNode;
    centralized?: boolean;
}) {
    return <div className="pm-privacy-layout pm-privacy-layout--full">
        <section className="pm-card pm-privacy-main" aria-labelledby="privacy-editor-heading">
            <div className="pm-privacy-intro">
                <h2 id="privacy-editor-heading">Profile visibility</h2>
                <p>Set who can see each field and section.</p>
            </div>
            <div className="pm-privacy-groups">
                <fieldset className="pm-privacy-fieldset" disabled={disabled}>
                    <legend className="pm-privacy-legend">Profile audience</legend>
                    <div className="pm-privacy-field-row">
                        <label htmlFor="privacy-global" className="pm-privacy-field-label">Who can open your profile</label>
                        {centralized ? <PMDropdown id="privacy-global" value={globalVisibility} options={[{value:'public',label:'Public'},{value:'members_only',label:'Community only'},{value:'private',label:'Only me'}]} placeholder="Choose audience" required disabled={disabled} className="pm-privacy-select" aria-label="Who can open your profile" onValueChange={value => onGlobalChange(value as ProfileGlobalVisibility)}/> : <select id="privacy-global" className="pm-select pm-privacy-select" value={globalVisibility} onChange={event => onGlobalChange(event.target.value as ProfileGlobalVisibility)}>
                            <option value="public">Public</option><option value="members_only">Community only</option><option value="private">Only me</option>
                        </select>}
                    </div>
                    <p className="pm-privacy-confidential pm-privacy-audience-note">Individual field choices can restrict, but cannot expand, your profile audience.</p>
                </fieldset>
                {groups.map(group => <VisibilityFields key={group.title} group={group} choices={choices} onChange={onChange} disabled={disabled} centralized={centralized}/>)}
            </div>
            {children}
        </section>
    </div>;
}

export function ProfilePrivacyTab({ groups, initialVisibility, globalVisibility }: Props) {
    const [choices, setChoices] = useState<Record<string, ProfilePrivacyAudience>>({ ...initialVisibility });
    const [savedChoices, setSavedChoices] = useState<Record<string, ProfilePrivacyAudience>>({ ...initialVisibility });
    const [audience, setAudience] = useState(globalVisibility);
    const [savedAudience, setSavedAudience] = useState(globalVisibility);
    const [saving, setSaving] = useState(false);
    const [message, setMessage] = useState('');
    const [error, setError] = useState('');
    const dirty = audience !== savedAudience || Object.keys(choices).some(key => choices[key] !== savedChoices[key]);
    const clearStatus = () => { setMessage(''); setError(''); };
    const save = (event: React.FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        if (saving || !dirty) return;
        setSaving(true); clearStatus();
        router.patch(applicationUrl('/settings/profile'), { field_visibility: choices, visibility: audience, tab: 'privacy' }, {
            preserveScroll: true,
            onSuccess: () => { setSavedChoices({ ...choices }); setSavedAudience(audience); setMessage('Privacy settings saved.'); },
            onError: errors => setError(Object.values(errors)[0] || 'Could not save your privacy settings. Please try again.'),
            onFinish: () => setSaving(false),
        });
    };
    return <form onSubmit={save}>
        <ProfilePrivacyEditor groups={groups} choices={choices} globalVisibility={audience} disabled={saving}
            onChange={(key, value) => { setChoices(current => ({ ...current, [key]: value })); clearStatus(); }}
            onGlobalChange={value => { setAudience(value); clearStatus(); }}>
            {error && <p className="pm-privacy-error" role="alert">{error}</p>}
            {message && <p className="pm-privacy-success" role="status">{message}</p>}
            <div className="pm-privacy-actions">
                <button type="button" className="pm-btn pm-btn-secondary pm-privacy-save" disabled={saving || !dirty} onClick={() => { setChoices({ ...savedChoices }); setAudience(savedAudience); clearStatus(); }}>Discard</button>
                <button type="submit" className="pm-btn pm-btn-primary pm-privacy-save" disabled={saving || !dirty || !groups.length}>{saving ? 'Saving...' : 'Save'}</button>
            </div>
        </ProfilePrivacyEditor>
    </form>;
}
