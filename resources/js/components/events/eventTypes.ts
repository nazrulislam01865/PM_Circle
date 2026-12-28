export type EventPreview = {
    slug: string; title: string; date: string; time: string; location: string;
    format: 'online' | 'in-person'; description: string; category: string;
    openToEveryone: boolean; sponsored: boolean; host: string;
};
export type AgendaItem = { time: string; title: string };
export type Speaker = { name: string; title: string };
export type EventDetail = EventPreview & {
    about: string | null; hostType: string | null; publisher: string; venue: string | null; address: string | null;
    coverUrl: string | null; mapUrl: string | null; mapLink: string | null; agenda: AgendaItem[]; speakers: Speaker[]; endTime: string | null;
    registrationOpen: boolean; discussionOpen: boolean; startsAt?: string; endsAt?: string | null;
};
export type EventAdvertisement = { logo?: string | null; company: string; initials: string; category: string; title: string; description: string; image: string; action: string; href: string };
export type EventSectionCopy = {
    ad_heading: string;
    listing_heading: string;
    create_label: string;
    search_placeholder: string;
    empty_heading: string;
    empty_description: string;
    detail_about: string;
    detail_agenda: string;
    detail_speakers: string;
    detail_location: string;
    detail_related: string;
    detail_discussion: string;
    detail_registration: string;
};
export type EventPageContent = EventSectionCopy & { title: string; description: string; host_title: string; host_description: string; host_visible: boolean; host_action: string; advertisements: EventAdvertisement[] };
export type EventPage<T> = { data: T[]; current_page: number; last_page: number; total: number; from: number | null; to: number | null; links: { url: string | null; label: string; active: boolean }[] };
export type EventComment = { id: number; name: string; message: string; avatar_path?: string | null; reactions?: { total: number; viewer: string | null } | null };
export type EventSummary = { id: number; title: string; slug: string; status: string };
const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'] as const;
export function eventDateParts(isoDate: string): { day: string; month: string; full: string } {
    const [year, month, day] = isoDate.split('-');
    const name = months[Number(month) - 1];
    if (!name || !year || !day) return { day: '--', month: '---', full: 'Date to be confirmed' };
    return { day, month: name.toUpperCase(), full: `${Number(day)} ${name} ${year}` };
}
export function eventHref(slug: string): string { return `/events/${encodeURIComponent(slug)}`; }
