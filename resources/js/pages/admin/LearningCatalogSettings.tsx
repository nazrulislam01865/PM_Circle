import { SectionArtworkPicker } from '@/components/admin/SectionArtworkPicker';
import { applicationUrl } from '@/lib/application-url';
import { Head, Link, useForm, usePage } from '@inertiajs/react';
import { ArrowLeft, Save } from 'lucide-react';
import { AdminLayout } from '@/layouts/admin/AdminLayout';
import type { CatalogSettings } from '@/components/learning/catalogSettings';

type EditableSettings = Omit<CatalogSettings, 'detail_button'>;
type TextKey = Exclude<keyof EditableSettings, 'starting_enabled' | 'topics_enabled'>;
export default function LearningCatalogSettings({ settings, sections }: { settings: EditableSettings; sections: Record<string, TextKey[]> }) {
    const form = useForm({...settings, fallback_cover_file: null as File|null, fallback_icon_file: null as File|null, fallback_cover_remove: false, fallback_icon_remove: false});
    const submit = () => { form.transform(data => ({...data, _method: 'put'})); form.post(applicationUrl('/admin/learning/courses/catalog-settings'), {preserveScroll:true, forceFormData:true, onSuccess: () => form.setData(data => ({...data, fallback_cover_file:null, fallback_icon_file:null, fallback_cover_remove:false, fallback_icon_remove:false}))}); };
    const { flash } = usePage<{flash?: {status?: string}}>().props;
    const fields = (items: [TextKey, string][]) => items.map(([key, label]) => <label key={key} className="pm-admin-field pm-course-admin-wide"><span>{label}</span>{key.includes('description') ? <textarea rows={3} maxLength={500} value={form.data[key]} onChange={e => form.setData(key,e.target.value)}/> : <input maxLength={120} value={form.data[key]} onChange={e => form.setData(key,e.target.value)}/>} {form.errors[key] && <small className="pm-admin-error" role="alert">{form.errors[key]}</small>}</label>);
    return <AdminLayout active="/admin/learning/courses/catalog-settings" title="Browse Courses settings" subtitle="Manage the public and member course catalog presentation.">
        <Head title="Browse Courses settings | PMwaypoint Admin"/>
        <div className="pm-course-admin-heading pm-course-admin-editor-head"><Link href={applicationUrl("/admin/learning/courses")} className="pm-admin-button"><ArrowLeft size={16}/> Course library</Link><Link href={applicationUrl("/learning")} className="pm-admin-button">View catalog</Link></div>
        {flash?.status && <p className="pm-admin-notice pm-admin-notice-success" role="status">{flash.status}</p>}
        <form className="pm-course-admin-editor" onSubmit={e => {e.preventDefault(); submit();}}>
            <section className="pm-admin-panel pm-course-admin-section"><h2>Page heading</h2>{fields([['title','Title'],['description','Description']])}</section>
            <section className="pm-admin-panel pm-course-admin-section"><h2>Guided catalogue · Find Your Starting Point</h2><label className="pm-course-admin-publish"><input type="checkbox" checked={form.data.starting_enabled} onChange={e => form.setData('starting_enabled',e.target.checked)}/> Show starting point filter card</label>{fields([['starting_title','Card title'],['starting_description','Card description'],['starting_button','Button label']])}<p>Only shown in the guided catalogue (?view=guided). The dialog filters the published course catalog by career level, topic, learning goal, weekly study time and access. Topics come from Course categories in Master data.</p></section>
            <section className="pm-admin-panel pm-course-admin-section"><h2>Catalog controls</h2><label className="pm-course-admin-publish"><input type="checkbox" checked={form.data.topics_enabled} onChange={e => form.setData('topics_enabled',e.target.checked)}/> Show topic filter or shortcuts</label>{fields([['search_placeholder','Search placeholder'],['empty_title','Empty state title'],['empty_description','Empty state description']])}<p>Categories, levels, access, course order and cards are managed in Course Library and Master data.</p></section>
            <section className="pm-admin-panel pm-course-admin-section"><h2>Course artwork fallbacks</h2><p>A course’s uploaded cover or thumbnail always wins. When neither exists, optional shared artwork is used; leaving both blank keeps the current book icon.</p>{(['fallback_cover','fallback_icon'] as const).map(key=><SectionArtworkPicker key={key} label={key==='fallback_cover'?'Fallback course cover':'Fallback course icon'} src={form.data[`${key}_remove`] ? '' : settings[key]} file={form.data[`${key}_file`]} onFile={file=>form.setData(`${key}_file`,file)} onRemove={()=>form.setData(`${key}_remove`,true)} error={form.errors[`${key}_file`]}/>)}</section>
            {Object.entries(sections).map(([heading, keys]) => <section key={heading} className="pm-admin-panel pm-course-admin-section"><h2>{heading}</h2>{fields(keys.map(key => [key, key.replace(/^detail_/, '').replaceAll('_', ' ').replace(/^./, char => char.toUpperCase())]))}</section>)}
            <div className="pm-course-content-form-actions"><button type="submit" className="pm-admin-button pm-admin-button-primary" disabled={form.processing}><Save size={16}/>{form.processing ? 'Saving…' : 'Save changes'}</button></div>
        </form>
    </AdminLayout>;
}
