// Selectable zones are fixed-offset (no daylight saving changes).
const offsets: Record<string, number> = {'Asia/Dhaka':360, UTC:0, 'Asia/Kolkata':330, 'Asia/Dubai':240, 'Asia/Singapore':480};
export function publishingPreview(settings: {frequency?:string;timezone:string;publish_day:string;publish_time:string;lead_hours:string;publish_days?:string[];publish_times?:string[]}, now = new Date()) {
    const offset=(offsets[settings.timezone]??0)*60_000;
    const local=new Date(now.getTime()+offset);
    const threshold=now.getTime()+Number(settings.lead_hours)*3_600_000;
    const days=settings.publish_days?.length?settings.publish_days:[settings.publish_day];
    const times=[...(settings.publish_times?.length?settings.publish_times:[settings.publish_time])].sort();
    let publish: Date | undefined;
    for(let i=0;i<=14&&!publish;i++) {
        const day=new Date(Date.UTC(local.getUTCFullYear(),local.getUTCMonth(),local.getUTCDate()+i));
        if(settings.frequency!=='daily'&&!days.includes(String(day.getUTCDay())))continue;
        for(const time of times) {
            const [hour,minute]=time.split(':').map(Number);
            const candidate=new Date(day.getTime()+hour*3_600_000+minute*60_000-offset);
            if(candidate.getTime()>threshold){publish=candidate;break;}
        }
    }
    publish ??= new Date(threshold+7*86400_000);
    const draft=new Date(publish.getTime()-Number(settings.lead_hours)*3_600_000);
    const label=(date:Date)=>`${new Intl.DateTimeFormat('en-GB',{timeZone:settings.timezone,weekday:'short'}).format(date)}, ${new Intl.DateTimeFormat('en-GB',{timeZone:settings.timezone,day:'numeric',month:'short'}).format(date)} · ${new Intl.DateTimeFormat('en-US',{timeZone:settings.timezone,hour:'numeric',minute:'2-digit',hour12:true}).format(date)}`;
    const week=new Date(publish.getTime()+offset);
    const publicationDate=week.toISOString().slice(0,10);
    week.setUTCDate(week.getUTCDate()-(week.getUTCDay()+6)%7);
    return {draftAt:draft.getTime(),draft:label(draft),publish:label(publish),weekStart:week.toISOString().slice(0,10),publicationDate};
}

const validTime = (value: string) => /^([01]\d|2[0-3]):[0-5]\d$/.test(value);

/** Preserve existing slots; propose distinct editable times when adding slots. */
export function resizePublicationTimes(times: string[], count: number): string[] {
    const size = Math.max(1, Math.min(3, count));
    const result = times.slice(0, size);
    if (!result.length || !validTime(result[0])) result[0] = '09:00';
    const [hour, minute] = result[0].split(':').map(Number);
    for (let index = 1; index < size; index++) {
        if (validTime(result[index] ?? '') && !result.slice(0, index).includes(result[index])) continue;
        let minutes = (hour * 60 + minute + index * 480) % 1440;
        const format = (value: number) => `${String(Math.floor(value / 60)).padStart(2, '0')}:${String(value % 60).padStart(2, '0')}`;
        while (result.includes(format(minutes))) minutes = (minutes + 60) % 1440;
        result[index] = format(minutes);
    }
    return result;
}

export function scheduleValidation(settings: {generation_mode:string;frequency:string;publish_days:string[];publish_times:string[]}): string {
    if (settings.frequency === 'weekly' && !settings.publish_days.length) return 'Select at least one weekday.';
    const times = settings.publish_times;
    if (settings.generation_mode === 'single' ? times.length !== 1 : times.length < 2 || times.length > 3) return 'Choose the required number of publication times.';
    if (times.some(time => !validTime(time))) return 'Enter a valid time for every publication slot.';
    if (new Set(times).size !== times.length) return 'Publication times must be different.';
    return '';
}

/** The editor's selected datetime is interpreted in the configured scheduling zone. */
export function publicationTimestamp(value: string, timezone: string): number {
    if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value) || !(timezone in offsets)) return NaN;
    return Date.parse(`${value}:00Z`) - offsets[timezone] * 60_000;
}
