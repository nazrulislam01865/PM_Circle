import { applicationUrl } from '@/lib/application-url';
import { Link } from '@inertiajs/react';
import { CheckField, Field } from './SettingsShared';

type Props = { compact?: boolean; id: string; enabled: boolean; prompt: string; model: string; connection?: string; onEnabled: (value: boolean) => void; onPrompt: (value: string) => void; error?: string; enabledError?: string };

export function EditorialCoverSettings({ compact = false, id, enabled, prompt, model, connection, onEnabled, onPrompt, error, enabledError }: Props) {
    return <>
        <CheckField checked={enabled} onChange={onEnabled}>Generate AI cover images</CheckField>
        {enabledError && <p role="alert" className="pm-admin-error">{enabledError}</p>}
        <div className="pm-admin-editor-actions"><span>Image connection: {connection ?? 'Not configured'}</span><Link className="pm-admin-button" href={applicationUrl("/admin/ai/workspace/keys?provider=openai&slot=editorial_image_api_key")}>Manage connection</Link></div>
        {!compact && connection !== 'Configured' && <p className="pm-admin-hint">Leave cover generation off until the image connection and pricing are configured.</p>}
        {!compact && <p className="pm-admin-hint">Image model: {model}. Uses a separate paid image request with approved AI Workspace pricing and budgets. Publication waits for a ready cover when enabled.</p>}
        {(!compact || enabled || !!error) && <Field id={`${id}-cover-prompt`} label="Image instructions (optional)" error={error}>
            <textarea id={`${id}-cover-prompt`} rows={3} maxLength={1000} value={prompt} onChange={event => onPrompt(event.target.value)} aria-invalid={!!error || undefined} placeholder="Professional editorial illustration, realistic workplace, no text"/>
        </Field>}
    </>;
}
