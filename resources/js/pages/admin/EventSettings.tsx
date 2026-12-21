import { applicationUrl } from '@/lib/application-url';
import { Link, useForm } from '@inertiajs/react';
import { AdminLayout } from '@/layouts/admin/AdminLayout';
import { SectionArtworkPicker } from '@/components/admin/SectionArtworkPicker';
import { EventFormErrors } from '@/components/events/EventComponents';
import type { EventAdvertisement, EventPageContent } from '@/components/events/eventTypes';
const adFields = [['company', 'Company name', 120], ['initials', 'Company initials', 5], ['category', 'Category', 80], ['title', 'Headline', 120], ['description', 'Description', 500], ['action', 'Button label', 60], ['href', 'Button destination (HTTPS)', 2048]] as const;
const sectionFields = {
    'Listing and filters': [
        ['ad_heading', 'Ad heading'],
        ['listing_heading', 'Listing heading'],
        ['create_label', 'Create label'],
        ['search_placeholder', 'Search placeholder'],
        ['empty_heading', 'Empty heading'],
        ['empty_description', 'Empty description'],
    ],
    'Event detail sections': [
        ['detail_about', 'About'],
        ['detail_agenda', 'Agenda'],
        ['detail_speakers', 'Speakers'],
        ['detail_location', 'Location'],
        ['detail_related', 'Related'],
        ['detail_discussion', 'Discussion'],
        ['detail_registration', 'Registration'],
    ],
} as const;
const emptyAd: EventAdvertisement = {company: '', initials: '', category: '', title: '', description: '', image: '', action: '', href: ''};
export default function EventSettings({ content }: { content: EventPageContent }) {
    type EditableAd = EventAdvertisement & {image_file?: File|null; logo_file?: File|null};
    const form = useForm<Omit<EventPageContent, 'advertisements'> & {advertisements: EditableAd[]}>(content);
    const patchAd = (index: number, patch: Partial<EditableAd>) => form.setData('advertisements',form.data.advertisements.map((ad,j)=> index===j ? {...ad,...patch} : ad));
    const save = () => {
        const url = applicationUrl('/admin/events/settings');
        if(form.data.advertisements.some(ad=>ad.image_file || ad.logo_file)) {
            form.transform(data=>({...data,_method:'put'}));
            form.post(url, {preserveScroll:true,forceFormData:true});
        } else {
            form.transform(data=>data);form.put(url,{preserveScroll:true});
        }
    };
    return <AdminLayout title="Event page settings" subtitle="Manage page content and company advertisement slides." active="/admin/events"><form className="pm-event-editor" onSubmit={e => {e.preventDefault(); save();}}>
        {([
            {title:'Page banner', fields:[['title','Page title',120],['description','Page description',500]]},
            {title:'Host promotion', fields:[['host_title','Host promotion title',120],['host_description','Host promotion description',500],['host_action','Contact button label',60]]},
        ] as const).map(group => <section key={group.title} className="pm-admin-panel pm-event-editor"><h2>{group.title}</h2>{group.fields.map(([key,label,max])=><label className="pm-admin-field" key={key}><span>{label}</span><textarea rows={key.endsWith('description')?3:1} required maxLength={max} value={form.data[key]} onChange={e=>form.setData(key,e.target.value)}/></label>)}{group.title==='Host promotion' && <label className="pm-event-editor-check"><input type="checkbox" checked={form.data.host_visible} onChange={e=>form.setData('host_visible',e.target.checked)}/>Show host promotion</label>}</section>)}
        {Object.entries(sectionFields).map(([heading, fields]) => <section key={heading} className="pm-admin-panel pm-event-editor"><h2>{heading}</h2>{fields.map(([key, label]) => <label key={key} className="pm-admin-field"><span>{label}</span><textarea rows={key === 'empty_description' ? 3 : 1} required maxLength={key === 'empty_description' ? 500 : 120} value={form.data[key]} onChange={e => form.setData(key, e.target.value)}/>{form.errors[key] && <small role="alert">{form.errors[key]}</small>}</label>)}</section>)}
        <section className="pm-admin-panel pm-event-editor"><h2>Company advertisements</h2><p>Slides appear in the order below. Remove all slides to hide the banner.</p>{form.data.advertisements.map((ad, i) => <div key={i} className="pm-admin-panel pm-event-editor"><div className="pm-event-section-heading"><strong>Advertisement {i + 1}</strong><button type="button" className="pm-admin-button" onClick={() => form.setData('advertisements', form.data.advertisements.filter((_, j) => i !== j))}>Remove</button></div><div className="pm-admin-field-grid">{adFields.map(([key, label, max]) => <label className="pm-admin-field" key={key}><span>{label}</span><input type={key === 'href' ? 'url' : 'text'} required maxLength={max} value={ad[key]} onChange={e => form.setData('advertisements', form.data.advertisements.map((a, j) => j === i ? {...a, [key]: e.target.value} : a))}/></label>)}<label className="pm-admin-field"><span>Banner image URL (HTTPS alternative to upload)</span><input type="text" value={ad.image ?? ''} maxLength={2048} onChange={e=>patchAd(i,{image:e.target.value})}/></label>
            <SectionArtworkPicker label="Advertisement banner image" src={ad.image} file={ad.image_file ?? null} onFile={image_file=>patchAd(i,{image_file})} onRemove={()=>patchAd(i,{image:''})}/>
            <SectionArtworkPicker label="Company icon (otherwise initials)" src={ad.logo ?? ''} file={ad.logo_file ?? null} onFile={logo_file=>patchAd(i,{logo_file})} onRemove={()=>patchAd(i,{logo:''})}/></div></div>)}<button className="pm-admin-button" type="button" disabled={form.data.advertisements.length >= 10} onClick={() => form.setData('advertisements', [...form.data.advertisements, {...emptyAd}])}>Add advertisement</button></section>
        <EventFormErrors errors={form.errors}/><div className="pm-event-editor-actions"><button type="submit" className="pm-admin-button pm-admin-button-primary" disabled={form.processing}>{form.processing ? 'Saving…' : 'Save settings'}</button><Link className="pm-admin-button" href={applicationUrl("/admin/events")}>Cancel</Link></div>
    </form></AdminLayout>;
}
