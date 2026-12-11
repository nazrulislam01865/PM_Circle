import { applicationUrl } from '@/lib/application-url';
import { Link, usePage } from '@inertiajs/react';
import { Bell, ChevronRight, Trash2, MessageCircle } from 'lucide-react';
import { useNotificationCenter, type Notification } from './NotificationCenter';

function safeUrl(value: string): string {
    return value.startsWith('/') && !value.startsWith('//') ? value : '/dashboard/features/notifications';
}

function notificationDate(value: string, settings?: { notification_locale?: string; notification_timezone?: string; notification_clock?: string }): string {
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return '';
    try {
        return date.toLocaleString(settings?.notification_locale ?? 'en-BD', { dateStyle: 'medium', timeStyle: 'short', timeZone: settings?.notification_timezone ?? 'Asia/Dhaka', hour12: settings?.notification_clock !== '24-hour' });
    } catch {
        return date.toLocaleString('en-BD', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Dhaka' });
    }
}

export function NotificationItem({ item, onSelect }: { item: Notification; onSelect?: () => void }) {
    const { markRead } = useNotificationCenter();
    const { auth } = usePage<{ auth?: { user?: { settings?: { notification_locale?: string; notification_timezone?: string; notification_clock?: string } } } }>().props;
    const settings = auth?.user?.settings;
    return <Link href={applicationUrl(safeUrl(item.url))} className={`pm-notification-item${item.read_at ? '' : ' is-unread'}`}
        onClick={() => { void markRead(item.id); onSelect?.(); }}>
        <span className="pm-notification-icon" aria-hidden="true">{item.type === 'report_removed' ? <Trash2 size={19}/> : item.type === 'report_kept' ? <MessageCircle size={19}/> : <Bell size={17}/>}</span>
        <span className="pm-notification-copy">{item.title && <strong>{item.title}</strong>}<span>{item.message}</span><small>{notificationDate(item.created_at, settings)}</small></span>
        {!item.read_at && <span className="pm-notification-unread-dot" aria-label="Unread"/>}
        <ChevronRight size={16} aria-hidden="true"/>
    </Link>;
}

export function NotificationList({ compact = false, onSelect, unreadOnly = false }: { compact?: boolean; onSelect?: () => void; unreadOnly?: boolean }) {
    const { items, loading, error, hasMore, loadMore, refresh } = useNotificationCenter();
    const filtered = unreadOnly ? items.filter(item => !item.read_at) : items;
    const displayed = compact ? filtered.slice(0, 5) : filtered;
    if (loading && !items.length) return <p className="pm-notification-message" role="status">Loading notifications…</p>;
    if (error && !displayed.length) return <div className="pm-notification-message" role="alert">Notifications are temporarily unavailable. <button type="button" onClick={() => void refresh()}>Try again</button></div>;
    if (!displayed.length && !hasMore) return <p className="pm-notification-message">{unreadOnly ? "No unread notifications." : "No notifications yet. New activity will appear here."}</p>;
    return <div className="pm-notification-list">
        {displayed.map(item => <NotificationItem key={item.id} item={item} onSelect={onSelect}/>)}
        {!compact && hasMore && <button type="button" className="pm-notification-more" onClick={() => void loadMore()}>Load older notifications</button>}
    </div>;
}
