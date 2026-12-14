import { useAdminAccess } from '@/lib/admin-access';
import { applicationUrl } from '@/lib/application-url';
import { router } from '@inertiajs/react';
import { useEffect, useState, type FormEvent } from 'react';
import { AlertCircle, CheckCircle2, Database, Link2, Plus, Save, Trash2 } from 'lucide-react';
import { AdminChoice } from '@/components/admin/AdminChoice';
import { AdminLayout } from '@/layouts/admin/AdminLayout';

type Category = { value: string; label: string; can_add: boolean };
type Option = { id: number; value: string; label: string; sort_order: number; is_active: boolean };
type Props = { categories: Category[]; options: Record<string, Option[]>; selectedCategory: string; navigation: boolean; supportedQuestionTypes?: {value: string; label: string}[] };

function OptionEditor({ option, navigation, imageRatios, sharedQuestionTypes }: { option: Option; navigation: boolean; imageRatios: boolean; sharedQuestionTypes: boolean }) {
    const {can}=useAdminAccess();
    const mayEdit=can(navigation?'navigation.edit_all':'master.edit_all');
    const mayDelete=!navigation&&can('master.delete');
    const [label, setLabel] = useState(option.label);
    const [order, setOrder] = useState(String(option.sort_order));
    const [active, setActive] = useState(option.is_active);
    const [busy, setBusy] = useState(false);
    const [destination, setDestination] = useState(option.value);
    const [error, setError] = useState('');
    const [saved, setSaved] = useState(false);
    const [confirmDelete, setConfirmDelete] = useState(false);
    const base = navigation ? '/admin/navigation' : '/admin/master-data';

    useEffect(() => { setLabel(option.label); setOrder(String(option.sort_order)); setActive(option.is_active); setDestination(option.value); }, [option.label, option.sort_order, option.is_active, option.value]);
    const changed = label !== option.label || Number(order) !== option.sort_order || active !== option.is_active || (navigation && destination !== option.value);
    function submit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        if (!mayEdit || !changed || busy) return;
        setError(''); setSaved(false); setBusy(true);
        router.patch(applicationUrl(`${base}/${option.id}`), { label: label.trim(), sort_order: Number(order), is_active: active, ...(navigation ? { value: destination.trim() } : {}) }, {
            preserveScroll: true,
            onSuccess: () => setSaved(true),
            onError: errors => setError(Object.values(errors).join(' ') || 'Unable to update this value.'),
            onFinish: () => setBusy(false),
        });
    }
    function remove() {
        if (!mayDelete || !sharedQuestionTypes || busy) return;
        setBusy(true); setError(''); setSaved(false);
        router.delete(applicationUrl(`${base}/${option.id}`), { preserveScroll: true,
            onError: errors => setError(Object.values(errors).join(' ') || 'Unable to remove this question type.'),
            onFinish: () => { setBusy(false); setConfirmDelete(false); },
        });
    }
    return <div className="pm-admin-option-card">
        <form className="pm-admin-master-row" onSubmit={submit} aria-label={`Edit ${option.value}`}>
            <div className="pm-admin-master-code">{navigation ? <div className="pm-admin-field"><label htmlFor={`master-destination-${option.id}`}>Destination</label><input id={`master-destination-${option.id}`} value={destination} maxLength={160} required onChange={event => { setDestination(event.target.value); setSaved(false); }}/></div> : <><strong>{option.value}</strong>{sharedQuestionTypes && <small>{option.value === 'single_choice' ? 'Courses and PMP' : 'Courses'}</small>}<small>{imageRatios ? 'Aspect ratio' : sharedQuestionTypes ? 'Answer behaviour' : 'Stored value (fixed)'}</small></>}</div>
            <div className="pm-admin-field"><label htmlFor={`master-label-${option.id}`}>Display label</label><input id={`master-label-${option.id}`} maxLength={160} required value={label} onChange={event => { setLabel(event.target.value); setSaved(false); }}/></div>
            <div className="pm-admin-field pm-admin-master-order"><label htmlFor={`master-order-${option.id}`}>Order</label><input type="number" min="0" max="65535" id={`master-order-${option.id}`} required value={order} onChange={event => { setOrder(event.target.value); setSaved(false); }}/></div>
            <label className="pm-admin-master-active"><input type="checkbox" checked={active} onChange={event => { setActive(event.target.checked); setSaved(false); }}/> Active</label>
            {sharedQuestionTypes ? <div className="pm-admin-master-option-actions"><button className="pm-admin-button pm-admin-button-quiet" type="submit" disabled={!mayEdit || !changed || busy}><Save size={16}/>{busy ? 'Working…' : 'Save'}</button><button type="button" className="pm-admin-button pm-admin-button-quiet" disabled={!mayDelete || busy} onClick={() => setConfirmDelete(true)} aria-label={`Delete ${option.label}`}><Trash2 size={16}/> Delete</button></div> : <button className="pm-admin-button pm-admin-button-quiet" type="submit" disabled={!mayEdit || !changed || busy}><Save size={16}/>{busy ? 'Saving…' : 'Save'}</button>}
        </form>
        {sharedQuestionTypes && confirmDelete && <div className="pm-admin-master-option-actions" role="group" aria-label="Confirm question type removal"><span>Remove this type from new question forms? Existing questions will be kept.</span><button type="button" className="pm-admin-button pm-admin-button-quiet" disabled={busy} onClick={() => setConfirmDelete(false)}>Cancel</button><button type="button" className="pm-admin-button pm-admin-button-primary" disabled={busy} onClick={remove}>Confirm delete</button></div>}
        {(error || saved) && <p className={error ? 'pm-admin-error' : 'pm-admin-master-success'} role={error ? 'alert' : 'status'}>{error || 'Saved successfully'}</p>}
    </div>;
}

export default function MasterData({ categories, options, selectedCategory, navigation, supportedQuestionTypes = [] }: Props) {
    const {can}=useAdminAccess();
    const [value, setValue] = useState('');
    const [label, setLabel] = useState('');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const [notice, setNotice] = useState('');
    const category = categories.find(item => item.value === selectedCategory);
    const rows = options[selectedCategory] ?? [];
    const imageRatios = selectedCategory === 'editorial_image_ratio';
    const sharedQuestionTypes = selectedCategory === 'question_type';
    const availableTypes = supportedQuestionTypes.filter(type => !rows.some(row => row.value === type.value));
    const base = navigation ? '/admin/navigation' : '/admin/master-data';
    useEffect(() => { setValue(''); setLabel(''); setError(''); setNotice(''); }, [selectedCategory, navigation]);

    function addOption(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        if (!category || busy) return;
        setBusy(true); setError(''); setNotice('');
        router.post(applicationUrl(base), { category: selectedCategory, value: value.trim(), label: label.trim() }, {
            preserveScroll: true,
            onSuccess: () => { setValue(''); setLabel(''); setNotice('New value added.'); },
            onError: errors => setError(Object.values(errors).join(' ') || 'Unable to add this value.'),
            onFinish: () => setBusy(false),
        });
    }

    return <AdminLayout active={base} selectedCatalogCategory={selectedCategory} title={navigation ? 'Navigation control' : 'Master data'}
        subtitle={navigation ? 'Manage public header menu labels, links, order and visibility.' : 'Manage dropdown choices. Homepage icon images are uploaded individually in Homepage control.'}>
        <section className="pm-admin-panel pm-admin-master-intro">{navigation ? <Link2 size={22} aria-hidden="true"/> : <Database size={22} aria-hidden="true"/>}
            <div><h2>{category?.label ?? 'Select a category'}</h2><p>{navigation ? 'Manage header links. External and administrative URLs are not accepted.' : imageRatios ? 'Manage shared image aspect ratios. Set the pixel dimensions in Image generation connection.' : sharedQuestionTypes ? 'Manage shared question types. Add, rename, reorder, deactivate or delete them. Existing questions and results are preserved. PMP currently supports single-answer scoring.' : category && !category.can_add ? 'You can rename, reorder or deactivate these options. Their internal values are stable because application rules, scoring and other workflows depend on them.' : 'Only active values appear in the relevant forms. Homepage icons are uploaded on each item.'}</p></div>
            <span className="pm-admin-catalog-count">{rows.filter(row => row.is_active).length} active</span>
        </section>
        {notice && <p className="pm-admin-notice pm-admin-notice-success" role="status"><CheckCircle2 size={18}/>{notice}</p>}
        {error && <p className="pm-admin-notice pm-admin-notice-error" role="alert"><AlertCircle size={18}/>{error}</p>}
        <section className="pm-admin-panel pm-admin-master-main" aria-label={`${category?.label ?? 'Master data'} values`}>
            <div className="pm-admin-master-rows">{rows.length ? rows.map(option => <OptionEditor key={option.id} option={option} navigation={navigation} imageRatios={imageRatios} sharedQuestionTypes={sharedQuestionTypes}/>) : <p className="pm-admin-empty">No values available. Add a value below or run the master-data seeder.</p>}</div>
            {category?.can_add && can(navigation?'navigation.create':'master.create') && <form onSubmit={addOption} className="pm-admin-master-create">
                <h3>Add {navigation ? 'a destination' : imageRatios ? 'an aspect ratio' : sharedQuestionTypes ? 'a question type' : 'a dropdown value'}</h3><p>{navigation ? 'Only existing internal website routes are allowed.' : sharedQuestionTypes ? 'Choose an implemented answer behaviour and set its display label.' : 'New values appear in the relevant dropdown after saving.'}</p>
                {sharedQuestionTypes && availableTypes.length === 0 && <p className="pm-admin-empty">All supported answer behaviours are already in the catalog. Delete one to add it again; new scoring behaviours require implementation.</p>}
                <div className="pm-admin-master-create-fields">{sharedQuestionTypes ? <AdminChoice id="new-master-value" label="Answer behaviour" required value={value} options={availableTypes} onChange={next => { setValue(next); setLabel(availableTypes.find(type => type.value === next)?.label ?? ''); }}/> : <div className="pm-admin-field"><label htmlFor="new-master-value">{imageRatios ? 'Aspect ratio' : 'Stored value'}</label><input id="new-master-value" maxLength={160} required value={value} onChange={event => setValue(event.target.value)} placeholder={navigation ? '/learning' : imageRatios ? '16:9' : 'New value'}/></div>}
                    <div className="pm-admin-field"><label htmlFor="new-master-label">Display label</label><input id="new-master-label" maxLength={160} required value={label} onChange={event => setLabel(event.target.value)} placeholder={imageRatios ? 'Landscape · 16:9' : 'Label shown in dropdown'}/></div>
                    <button className="pm-admin-button pm-admin-button-primary" type="submit" disabled={busy || (sharedQuestionTypes && !availableTypes.some(type => type.value === value))}><Plus size={16}/>{busy ? 'Adding…' : sharedQuestionTypes ? 'Add question type' : 'Add value'}</button></div>
            </form>}
        </section>
    </AdminLayout>;
}
