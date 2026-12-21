import { Head, router, usePage } from "@inertiajs/react";
import { useState } from "react";
import { Bell } from "lucide-react";
import { GrowthLayout } from "@/layouts/pm/GrowthLayout";
import { useNotificationCenter } from "@/components/notifications/NotificationCenter";
import { applicationUrl } from "@/lib/application-url";
import "./growth-workspace.css";

function Body() {
  const [filter, setFilter] = useState<"all" | "unread">("all");
  const { items, unread, loading, error, hasMore, markRead, markAllRead, loadMore, refresh } =
    useNotificationCenter();
  const { auth } = usePage<{
    auth?: {
      user?: { settings?: { notification_locale?: string; notification_timezone?: string } };
    };
  }>().props;
  const shown = filter === "all" ? items : items.filter((n) => !n.read_at);
  const fmt = (v: string) => {
    const date = new Date(v);
    if (!Number.isFinite(date.getTime())) return "";
    try {
      return new Intl.DateTimeFormat(auth?.user?.settings?.notification_locale, {
        dateStyle: "medium",
        timeZone: auth?.user?.settings?.notification_timezone,
      }).format(date);
    } catch {
      return date.toLocaleDateString();
    }
  };
  return (
    <div className="wrap section gw-notifications">
      <div className="intro">
        <h1>Notifications</h1>
        <p>Updates from your learning and community.</p>
      </div>
      <div className="between">
        <nav className="tabs" aria-label="Notifications">
          {(["all", "unread"] as const).map((f) => (
            <button
              type="button"
              key={f}
              aria-pressed={f === filter}
              onClick={() => setFilter(f)}
              className={f === filter ? "active" : ""}
            >
              {f === "all" ? "All" : "Unread"}
            </button>
          ))}
        </nav>
        <button
          type="button"
          className="btn outline"
          disabled={unread === 0}
          onClick={() => void markAllRead()}
        >
          Mark all as read
        </button>
      </div>
      <div className="stack">
        {shown.map((n) => (
          <button
            key={n.id}
            type="button"
            className={"card between gw-notice " + (n.read_at ? "" : "unread")}
            onClick={async () => {
              await markRead(n.id);
              const dest =
                n.url.startsWith("/") && !n.url.startsWith("//") && !n.url.includes("\\")
                  ? n.url
                  : "/dashboard/features/notifications";
              router.visit(applicationUrl(dest));
            }}
          >
            <span>
              <Bell className="ico" aria-hidden="true" /> {n.title && <b>{n.title} </b>}
              {n.message}
            </span>
            <small>{fmt(n.created_at)}</small>
          </button>
        ))}
        {loading && !items.length ? (
          <p role="status">Loading notifications…</p>
        ) : error && !shown.length ? (
          <div role="alert">
            Unable to load notifications.{" "}
            <button type="button" onClick={() => void refresh()}>
              Try again
            </button>
          </div>
        ) : !shown.length && !hasMore ? (
          <div className="empty">
            {filter === "all" ? "No notifications yet." : "No unread notifications."}
          </div>
        ) : null}
        {hasMore && (
          <button type="button" className="btn outline" onClick={() => void loadMore()}>
            Load older notifications
          </button>
        )}
      </div>
    </div>
  );
}
export default function Notifications() {
  return (
    <GrowthLayout>
      <Head title="Notifications" />
      <Body />
    </GrowthLayout>
  );
}
