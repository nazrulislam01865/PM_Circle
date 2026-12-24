import { applicationUrl } from '@/lib/application-url';
import { Head, Link, router, useForm, usePage } from '@inertiajs/react';
import { useEffect, useRef, useState } from 'react';
import { GrowthLayout } from '@/layouts/pm/GrowthLayout';
import '@/../css/pm-growth-profile.css';
import type { DashboardShellData } from '@/types/dashboard';
import { useAppearance, type Appearance } from '@/hooks/use-appearance';
import { SettingsCard, SettingsRow, type SettingField, type SettingsSection, type SettingsValues } from '@/components/settings/SettingsCard';
import { ProfilePrivacyEditor, type ProfilePrivacyAudience, type ProfilePrivacyFieldGroup } from '@/components/profile/ProfilePrivacyTab';
import { SaveButton } from '@/components/pm/SaveButton';
import { ProgressBar } from '@/components/pm/ProgressBar';
import { Dialog, DialogContent, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import PasswordInput from '@/components/password-input';
import { PaymentHistory } from '@/components/settings/PaymentHistory';

const themeLabel = (mode: Appearance) => mode === 'dark' ? 'Dark' : mode === 'light' ? 'Light' : 'System';
type Balance = { allocated: number; remaining: number; used: number; reserved: number };
type Props = { privacyFieldGroups: ProfilePrivacyFieldGroup[]; sections: SettingsSection[]; savedValues: SettingsValues; sessionInfo: { browser: string; canRevokeOthers: boolean }; canDeleteAccount: boolean; aiBalance?: Balance };

export default function AccountSettings({ sections, privacyFieldGroups, savedValues, sessionInfo, canDeleteAccount, aiBalance }: Props) {
    const { memberShell } = usePage<{ memberShell: DashboardShellData }>().props;
    const { appearance, updateAppearance } = useAppearance();
    const [baseline, setBaseline] = useState<SettingsValues>(() => ({ ...savedValues, theme: themeLabel(appearance) }));
    const [draft, setDraft] = useState<SettingsValues>(baseline);
    const [active, setActive] = useState(0);
    const [advanced,setAdvanced] = useState(false);
    const emailForm=useForm({email:String(savedValues.email??''),password:''});
    const labels: Record<string,string>={'Learning & practice':'Preferences','Community':'Preferences','AI & usage':'Preferences','Plan & billing':'Membership'};
    const groupTitle=(s:string)=>labels[s]??s;
    const buttons=['Account','Security','Notifications','Privacy','Preferences','Membership','Data & account'];
    const [errors, setErrors] = useState<Record<string, string>>({});
    const [saving, setSaving] = useState(false);
    const [status, setStatus] = useState('');
    const [modal, setModal] = useState<string | null>(null);
    const [cachedBalance, setCachedBalance] = useState(aiBalance);
    const currentBalance = aiBalance ?? cachedBalance;
    const [balanceState, setBalanceState] = useState<'idle' | 'loading' | 'failed' | 'done'>('idle');
    const heading = useRef<HTMLHeadingElement>(null);
    const deleteForm = useForm({ password: '' });
    const revokeForm = useForm({ password: '' });
    const changed = Object.keys(draft).filter(key => draft[key] !== baseline[key]);
    const [title, , description, groups] = sections[active];
    const privacyChoices = (values: SettingsValues): Record<string, ProfilePrivacyAudience> => Object.fromEntries(privacyFieldGroups.flatMap(group => group.fields.map(field => [field.key, values[`privacy_${field.key}`] as ProfilePrivacyAudience])));
    const confirmNavigation = () => !changed.length || window.confirm('You have unsaved changes. Leave without saving?');

    useEffect(() => {
        if (!changed.length) return;
        const warn = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = ''; };
        window.addEventListener('beforeunload', warn);
        return () => window.removeEventListener('beforeunload', warn);
    }, [changed.length]);

    // Keep the settings control synchronized when another browser tab saves a theme.
    useEffect(() => {
        const currentTheme = themeLabel(appearance);
        if (baseline.theme === currentTheme) return;
        const previousTheme = baseline.theme;
        setBaseline(previous => ({ ...previous, theme: currentTheme }));
        setDraft(previous => previous.theme === previousTheme ? { ...previous, theme: currentTheme } : previous);
    }, [appearance, baseline.theme]);

    // Refresh only when the member opens AI & usage.
    const loadBalance = () => {
        setBalanceState('loading');
        router.reload({ only: ['aiBalance'], onSuccess: page => { const result = page.props.aiBalance as Balance | undefined; if (result) setCachedBalance(result); setBalanceState(result ? 'done' : 'failed'); }, onError: () => setBalanceState('failed'), onFinish: () => setBalanceState(state => state === 'loading' ? 'failed' : state) });
    };
    const selectSection = (index: number) => {
        setActive(index); setStatus(''); setAdvanced(false);
        if (sections[index][0] === 'AI & usage' && balanceState !== 'loading') loadBalance();
        requestAnimationFrame(() => { heading.current?.focus({ preventScroll: true }); window.scrollTo({ top: 0, behavior: 'auto' }); });
    };
    const editValue = (key: string, value: string | boolean) => {
        // Appearance belongs to this browser, so it applies at once instead of waiting for Save changes.
        if (key === 'theme') {
            const stored = updateAppearance(String(value).toLowerCase() as Appearance);
            setBaseline(previous => ({ ...previous, theme: value })); setDraft(previous => ({ ...previous, theme: value }));
            setStatus(stored ? 'Appearance updated.' : 'Appearance updated for this page only, because browser storage is blocked.');
            return;
        }
        setDraft(previous => ({ ...previous, [key]: value }));
        setErrors(previous => { const next = { ...previous }; delete next[key]; if (key.startsWith('privacy_')) { delete next[`field_visibility.${key.slice(8)}`]; delete next[`field_visibility_patch.${key.slice(8)}`]; delete next.field_visibility; delete next.field_visibility_patch; } return next; });
        setStatus('');
    };
    const discard = () => { setDraft({ ...baseline }); setErrors({}); setStatus('Unsaved changes discarded.'); };
    const save = () => {
        if (!changed.length || saving) return;
        const mode = String(draft.theme).toLowerCase() as Appearance;
        const data: Record<string, string | boolean | Record<string, ProfilePrivacyAudience>> = Object.fromEntries(changed.filter(key => key !== 'theme' && !key.startsWith('privacy_')).map(key => [key, draft[key]]));
        const privacyPatch = changed.filter(key => key.startsWith('privacy_'));
        if (privacyPatch.length) data.field_visibility_patch = Object.fromEntries(privacyPatch.map(key => [key.slice(8), draft[key] as ProfilePrivacyAudience]));
        const finish = (values: SettingsValues) => {
            const persisted = !changed.includes('theme') || updateAppearance(mode);
            const next = { ...values, theme: draft.theme }; setBaseline(next); setDraft(next);
            setStatus(persisted ? 'Settings saved.' : 'Settings applied, but browser storage is blocked. Appearance may reset when you leave this page.');
        };
        setErrors({}); setStatus('');
        if (!Object.keys(data).length) { finish(baseline); return; }
        setSaving(true);
        router.patch(applicationUrl('/settings/account'), data, { preserveScroll: true, preserveState: true,
            onSuccess: page => finish(page.props.savedValues as SettingsValues),
            onError: validation => {
                setErrors(validation); setStatus(validation.settings ?? 'Please correct the highlighted settings.');
                const privacyError = Object.keys(validation).some(key => key === 'visibility' || key === 'field_visibility' || key.startsWith('field_visibility'));
                const index = privacyError ? sections.findIndex(section => section[0] === 'Privacy') : sections.findIndex(section => section[3].some(group => group[1].some(field => Object.prototype.hasOwnProperty.call(validation, field.id))));
                if (index >= 0) { setActive(index); requestAnimationFrame(() => document.getElementById(privacyError ? (Object.keys(validation)[0].startsWith('field_visibility') && Object.keys(validation)[0].includes('.') ? `privacy-${Object.keys(validation)[0].split('.')[1]}` : 'privacy-global') : `setting-${Object.keys(validation)[0]}`)?.focus()); }
            }, onFinish: () => setSaving(false),
        });
    };
    const act = (field: SettingField) => {
        if (field.id === 'export') {
            const url = URL.createObjectURL(new Blob([JSON.stringify(baseline, null, 2)], { type: 'application/json' }));
            const link = document.createElement('a'); link.href = url; link.download = 'pmwaypoint-settings.json'; link.click(); setTimeout(() => URL.revokeObjectURL(url), 1000); return;
        }
        if (field.id === 'delete' || field.id === 'currentDevice' || field.id === 'otherDevice' || field.id === 'invoice') setModal(field.id);
    };
    const planLabel = memberShell.plan === 'premium' ? 'Plus' : memberShell.plan === 'pro' ? 'Pro' : 'Free';
    const balance = <div className="pm-settings-balance">{currentBalance ? <><p>Available AI credits: <strong>{currentBalance.remaining.toLocaleString()}</strong></p><ProgressBar value={currentBalance.used} max={currentBalance.allocated} label="Shared AI credits used"/><p>{currentBalance.used.toLocaleString()} used · {currentBalance.reserved.toLocaleString()} reserved</p></> : balanceState === 'failed' ? <p>Balance could not be loaded. <button type="button" onClick={loadBalance} className="pm-btn pm-btn-secondary pm-btn-sm">Retry</button></p> : <p role="status">Loading current balance…</p>}</div>;
    return <GrowthLayout mainClassName="wrap section growth-account-settings"><Head title="Account settings"/>
        <div className="pm-account-page pm-settings-workspace" data-text-size={draft.size === 'Large' ? 'large' : 'default'} data-reduce-motion={String(draft.motion === true)}>
            <header className="intro"><h1>Account settings</h1><p>Manage your account and preferences.</p></header>
            <div className="settings"><nav className="card side-nav" aria-label="Settings sections">
                {buttons.map(name => {const index=sections.findIndex(s=>groupTitle(s[0])===name); if(index<0)return null;
                    return <button key={name} type="button" className={groupTitle(title)===name?'active':''} aria-current={groupTitle(title)===name?'page':undefined} disabled={saving} onClick={()=>selectSection(index)}>{name}</button>;})}
            </nav>
            <section id="settings-section-panel" className="card" aria-labelledby="settings-section-title">
                <h2 id="settings-section-title" ref={heading} tabIndex={-1}>{groupTitle(title)}</h2><div className="spacer"/>
                {title==='Account'?<form className="stack" onSubmit={e=>{e.preventDefault();emailForm.patch(applicationUrl('/settings/account/email'),{onSuccess:()=>{emailForm.reset('password');setStatus('Account saved.');}});}}>
                    <label>Email<input type="email" autoComplete="email" required value={emailForm.data.email} onChange={e=>emailForm.setData('email',e.target.value)}/></label>
                    {emailForm.errors.email&&<small role="alert">{emailForm.errors.email}</small>}{emailForm.data.email!==savedValues.email&&<label>Confirm current password<input required type="password" autoComplete="current-password" value={emailForm.data.password} onChange={e=>emailForm.setData('password',e.target.value)}/></label>}
                    {emailForm.errors.password&&<small role="alert">{emailForm.errors.password}</small>}
                    <button type="submit" className="btn" disabled={emailForm.processing||emailForm.data.email===savedValues.email}>Save account</button></form>:
                title==='Security'?<Link className="btn outline" href={applicationUrl('/settings/security')}>Change password</Link>:
                title==='Privacy'?<Link className="link" href={applicationUrl('/settings/profile?tab=privacy')}>Manage profile privacy</Link>:
                title==='Plan & billing'?<Link className="link" href={applicationUrl('/membership')}>View membership</Link>:
                title==='Data & account'?<div className="stack"><p>Export your saved account preferences.</p><button type="button" className="btn outline" onClick={()=>act({id:'export'} as SettingField)}>Export my settings</button></div>:
                <div className="stack">{[['challengeNotify','Daily reminders'],['communityNotify','Community updates'],['learnNotify','Learning updates']].map(([k,label])=><label className="check" key={k}><input type="checkbox" checked={draft[k]===true} disabled={saving} onChange={e=>editValue(k,e.target.checked)}/>{label}</label>)}</div>}
                <details open={advanced} onToggle={e=>setAdvanced(e.currentTarget.open)} className="growth-settings-advanced"><summary>More {groupTitle(title).toLowerCase()} settings</summary>
                {groupTitle(title)==='Preferences'&&<label>Preferences section<select value={active} onChange={e=>{const index=Number(e.target.value);selectSection(index);setAdvanced(true);}}>{sections.map(([name],i)=>groupTitle(name)==='Preferences'?<option key={name} value={i}>{name}</option>:null)}</select></label>}
                <p>{description}</p>
                {groups.map(([groupTitle, fields]) => <SettingsCard key={groupTitle} title={groupTitle} summary={groupTitle === 'Usage balance' ? balance : undefined}>{fields.map(original => {
                    const field: SettingField = original.id === 'plans' ? { ...original, name: `${planLabel} plan` } : original.id === 'otherDevice' && !sessionInfo.canRevokeOthers ? { ...original, mode: 'unavailable', help: 'Requires database-backed sessions.' } : original;
                    return <SettingsRow key={field.id} centralized field={field} value={draft[field.id]} error={errors[field.id]} disabled={saving || (field.id === 'delete' && !canDeleteAccount) || (field.id === 'digest' && draft.mail !== true) || (['quietStart', 'quietEnd'].includes(field.id) && draft.quiet !== true)} onChange={value => editValue(field.id, value)} onAction={() => act(field)} confirmNavigation={confirmNavigation}/>;
                })}</SettingsCard>)}
                {title === 'Privacy' && <ProfilePrivacyEditor centralized groups={privacyFieldGroups} choices={privacyChoices(draft)} globalVisibility={String(draft.visibility)} disabled={saving} onChange={(key, value) => editValue(`privacy_${key}`, value)} onGlobalChange={value => editValue('visibility', value)}>
                    {Object.entries(errors).filter(([key]) => key === 'visibility' || key.startsWith('field_visibility')).map(([key, error]) => <p key={key} className="pm-privacy-error" role="alert">{error}</p>)}
                </ProfilePrivacyEditor>}
                </details>
                <p className={`pm-settings-status${Object.keys(errors).length ? ' pm-settings-error' : ''}`} role="status">{status}</p>
                {(advanced||changed.length>0)&&<div className="pm-settings-save-bar"><span>{changed.length ? `${changed.length} unsaved ${changed.length === 1 ? 'change' : 'changes'}` : 'No unsaved changes'}</span><div><button type="button" className="pm-btn pm-btn-secondary pm-btn-sm" disabled={saving || !changed.length} onClick={discard}>Discard</button><SaveButton className="pm-btn pm-btn-primary pm-btn-sm" busy={saving} saved={!changed.length && status === 'Settings saved.'} disabled={!saving && !changed.length} onSave={save}/></div></div>}
            </section></div>
        </div>
        <Dialog open={modal !== null} onOpenChange={open => { if (!open && !deleteForm.processing && !revokeForm.processing) { setModal(null); deleteForm.resetAndClearErrors(); revokeForm.resetAndClearErrors(); } }}><DialogContent className={`pm-settings-dialog${modal === 'invoice' ? ' pm-settings-payment-dialog' : ''}`}><DialogTitle>{modal === 'delete' ? 'Delete account' : modal === 'otherDevice' ? 'Sign out other devices' : modal === 'invoice' ? 'Payment history' : 'Current session'}</DialogTitle><DialogDescription>{modal === 'delete' ? 'This permanently removes your account. Confirm with your current password to continue.' : modal === 'otherDevice' ? 'Confirm your current password. Other browser sessions and remembered sign-ins will be revoked.' : modal === 'invoice' ? 'Your central payment orders. These are payment records, not tax invoices.' : 'This is the browser used for your current authenticated session.'}</DialogDescription>
            {modal === 'delete' ? <form noValidate onSubmit={event => { event.preventDefault(); deleteForm.delete(applicationUrl('/settings/profile'), { preserveScroll: true, onSuccess: () => { setModal(null); deleteForm.reset(); } }); }}><label htmlFor="settings-delete-password">Current password <span className="pm-settings-error">*</span></label><PasswordInput id="settings-delete-password" autoComplete="current-password" value={deleteForm.data.password} onChange={event => deleteForm.setData('password', event.target.value)} required aria-invalid={Boolean(deleteForm.errors.password)}/>{deleteForm.errors.password && <p role="alert" className="pm-settings-error">{deleteForm.errors.password}</p>}<div className="pm-settings-dialog-actions"><button type="button" className="pm-btn pm-btn-secondary" disabled={deleteForm.processing} onClick={() => { setModal(null); deleteForm.resetAndClearErrors(); }}>Close</button><button type="submit" className="pm-btn pm-btn-secondary pm-settings-danger" disabled={deleteForm.processing || !deleteForm.data.password}>Delete account</button></div></form> : modal === 'otherDevice' ? <form noValidate onSubmit={event => { event.preventDefault(); revokeForm.post(applicationUrl('/settings/account/revoke-sessions'), { preserveScroll: true, preserveState: true, onSuccess: () => { setModal(null); revokeForm.resetAndClearErrors(); setStatus('Other browser sessions signed out.'); } }); }}><label htmlFor="settings-revoke-password">Current password <span className="pm-settings-error">*</span></label><PasswordInput id="settings-revoke-password" autoComplete="current-password" value={revokeForm.data.password} onChange={event => revokeForm.setData('password', event.target.value)} required aria-invalid={Boolean(revokeForm.errors.password)}/>{revokeForm.errors.password && <p role="alert" className="pm-settings-error">{revokeForm.errors.password}</p>}<div className="pm-settings-dialog-actions"><button type="button" className="pm-btn pm-btn-secondary" disabled={revokeForm.processing} onClick={() => { setModal(null); revokeForm.resetAndClearErrors(); }}>Cancel</button><button type="submit" className="pm-btn pm-btn-primary" disabled={revokeForm.processing || !revokeForm.data.password}>{revokeForm.processing ? 'Signing out…' : 'Sign out other devices'}</button></div></form> : modal === 'invoice' ? <PaymentHistory/> : <><p className="pm-settings-session-info">{sessionInfo.browser || 'Browser information unavailable'}</p><div className="pm-settings-dialog-actions"><button type="button" className="pm-btn pm-btn-primary" onClick={() => setModal(null)}>Close</button></div></>}
        </DialogContent></Dialog>
    </GrowthLayout>;
}
