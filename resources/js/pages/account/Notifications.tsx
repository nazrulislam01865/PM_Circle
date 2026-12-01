import { useState } from 'react';
import { Bell } from 'lucide-react';
import { ContentPage } from '@/components/pm/ContentPage';
import { NotificationList } from '@/components/notifications/NotificationList';
import { useNotificationCenter } from '@/components/notifications/NotificationCenter';

function NotificationPageBody() {
    const [filter, setFilter] = useState<'all' | 'unread'>('all');
    const { unread, markAllRead } = useNotificationCenter();
    return <>
        <nav className="pm-feed-scope-tabs" aria-label="Notification filter">{(['all', 'unread'] as const).map(tab => <button key={tab} type="button" className={`pm-feed-scope-tab ${filter === tab ? 'active' : ''}`} aria-pressed={filter === tab} onClick={() => setFilter(tab)}>{tab === 'all' ? 'All' : 'Unread'}</button>)}</nav>
        <section className="pm-notification-page-list">
            {unread > 0 && <div className="pm-notification-title"><strong>{unread} unread</strong><button type="button" onClick={() => void markAllRead()}>Mark all as read</button></div>}
            <NotificationList unreadOnly={filter === 'unread'}/>
        </section>
        <p className="pm-feature-privacy"><Bell size={16}/> Notifications are private to your account. Realtime connection problems do not remove saved notifications.</p>
    </>;
}

export default function Notifications() {
    return <ContentPage title="All notifications" subtitle="Your learning, exam, event, AI usage and community activity updates.">
        <NotificationPageBody/>
    </ContentPage>;
}
