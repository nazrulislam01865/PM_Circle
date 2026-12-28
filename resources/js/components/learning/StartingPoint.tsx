import { Compass } from 'lucide-react';
import { useId, useState, type FormEvent } from 'react';
import { AdminChoice } from '@/components/admin/AdminChoice';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import type { CatalogSettings } from './catalogSettings';
import { LEARNING_GOAL_OPTIONS, WEEKLY_HOUR_OPTIONS, type CatalogChoice, type CatalogFilterSelection } from './courseCatalogSearch';

export function StartingPoint({ settings, filters, levelOptions, topicOptions, accessOptions, onApply, compact = false }: {
    settings: CatalogSettings;
    filters: CatalogFilterSelection;
    levelOptions: CatalogChoice[];
    topicOptions: CatalogChoice[];
    accessOptions: CatalogChoice[];
    onApply: (filters: CatalogFilterSelection) => void;
    /** The course catalogue's own banner, in place of the guide-page section. */
    compact?: boolean;
}) {
    const formId = useId();
    const [open, setOpen] = useState(false);
    const [preferences, setPreferences] = useState<CatalogFilterSelection>(filters);

    function changeOpen(next: boolean) {
        // Start from the current catalog selection; dismissing the dialog discards edits.
        if (next) setPreferences(filters);
        setOpen(next);
    }

    function update<K extends keyof CatalogFilterSelection>(field: K, value: CatalogFilterSelection[K]) {
        setPreferences(previous => ({ ...previous, [field]: value }));
    }

    function submit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        onApply(preferences);
        setOpen(false);
    }

    return <Dialog open={open} onOpenChange={changeOpen}>
        <section className={compact ? 'co-guide' : 'pm-learn-v3-starting'} aria-labelledby="pm-learn-start-title">
            {compact && <span className="co-guide-icon" aria-hidden="true"><Compass/></span>}
            <div className="pm-learn-v3-start-copy"><h2 id="pm-learn-start-title">{settings.starting_title}</h2><p>{settings.starting_description}</p></div>
            <DialogTrigger asChild><button type="button" className={compact ? 'btn' : 'pm-guide-button'}>{settings.starting_button}</button></DialogTrigger>
        </section>
        <DialogContent className="pm-starting-point-dialog pm-guide-public-shell" showCloseButton={false}>
            <DialogHeader className="pm-starting-point-header">
                <DialogTitle>{settings.starting_title}</DialogTitle>
                <DialogDescription>Tell us what you want to learn and how much time you can set aside.</DialogDescription>
            </DialogHeader>
            <div className="pm-starting-point-body">
                <form id={formId} className="pm-starting-point-form" onSubmit={submit}>
                    <AdminChoice id="starting-point-level" label="Career level" value={preferences.level} options={levelOptions} onChange={value => update('level', value)}/>
                    <AdminChoice id="starting-point-topic" label="Topic" value={preferences.topic} options={topicOptions} onChange={value => update('topic', value)}/>
                    <AdminChoice id="starting-point-goal" label="Learning goal" value={preferences.goal} options={LEARNING_GOAL_OPTIONS} onChange={value => update('goal', value)}/>
                    <AdminChoice id="starting-point-hours" label="Study time per week" value={preferences.weeklyHours} options={WEEKLY_HOUR_OPTIONS} onChange={value => update('weeklyHours', value)}/>
                    <p className="pm-learn-v3-meta">Courses must fit within your selected weekly study time.</p>
                    <AdminChoice id="starting-point-access" label="Access" value={preferences.access} options={accessOptions} onChange={value => update('access', value as CatalogFilterSelection['access'])}/>
                </form>
            </div>
            <DialogFooter className="pm-starting-point-actions">
                <button type="button" className="pm-guide-button is-outline pm-starting-point-close" onClick={() => setOpen(false)}>Close</button>
                <button type="submit" form={formId} className="pm-guide-button">Apply filters</button>
            </DialogFooter>
        </DialogContent>
    </Dialog>;
}
