import { Head, Link, router } from "@inertiajs/react";
import { BookOpen, Grid2X2, List, Target, Newspaper, MessageCircle, Check } from "lucide-react";
import { useState, type ReactNode } from "react";
import { applicationUrl } from "@/lib/application-url";
import { GrowthLayout } from "@/layouts/pm/GrowthLayout";
import "./growth-workspace.css";

type Tab = "overview" | "activity" | "progress" | "saved" | "milestones";
type Kind = "challenge" | "news" | "community";
type Filters = { growth: Tab; kind?: Kind | null; period?: string; page?: number };
type Entry = {
  id: string;
  href: string;
  media: string | null;
  kind: Kind;
  title: string;
  detail: string;
  date: string;
};
type WeekDay = {
  day: string;
  date: string;
  number: number;
  today: boolean;
  done: boolean;
  href: string | null;
};
type Workspace = {
  tab: Tab;
  allowed: Record<string, boolean>;
  period: "week" | "month" | "all";
  kind: Kind | null;
  page: number;
  today: string;
  locked?: boolean;
  completed?: number | null;
  read?: number | null;
  savedCount?: number;
  average?: number | null;
  habits?: string[];
  week?: WeekDay[];
  suggestions?: Partial<Record<Kind, string>>;
  stream?: { items: Entry[]; hasMore: boolean } | null;
  milestones?: { name: string; earned: boolean }[];
  buckets?: { label: string; value: number | null }[];
  skills?: { name: string; total: number }[];
  evaluations?: { slug: string; title: string; score: number | null; status: string | null }[];
  hasMore?: boolean;
};
const tabs: Record<Tab, string> = {
  overview: "Overview",
  activity: "My Activity",
  progress: "My Progress",
  saved: "Saved content",
  milestones: "Milestones",
};
const names: Record<Kind, string> = {
  challenge: "Challenge completed",
  news: "Article read",
  community: "Post published",
};
const types: Record<Kind, string> = {
  challenge: "Challenges",
  news: "Articles",
  community: "Community posts",
};
const ideas: Record<Kind, [string, string]> = {
  challenge: ["Think through a real scenario", "Daily Challenge"],
  news: ["Read a fresh perspective", "News & Insights"],
  community: ["Share a thought", "Community"],
};
function address({ growth, kind, period, page }: Filters) {
  const q = new URLSearchParams();
  if (growth !== "overview") q.set("growth", growth);
  if (kind) q.set("kind", kind);
  if (period && period !== "week") q.set("period", period);
  if (page && page > 1) q.set("page", String(page));
  return applicationUrl("/dashboard?" + (q.size ? q.toString() : "growth=overview"));
}
const NavLink = ({ to, children }: { to: string; children: ReactNode }) => (
  <Link className="link" href={applicationUrl(to)}>
    {children}
  </Link>
);
const Empty = ({ children }: { children: ReactNode }) => (
  <div className="empty">
    <BookOpen className="ico" aria-hidden="true" />
    <p>{children}</p>
  </div>
);
function Paging({ w, more }: { w: Workspace; more?: boolean }) {
  return w.page > 1 || more ? (
    <nav className="between gw-paging" aria-label="Pages">
      {w.page > 1 ? (
        <Link
          className="link"
          href={address({ growth: w.tab, kind: w.kind, period: w.period, page: w.page - 1 })}
        >
          Previous
        </Link>
      ) : (
        <span />
      )}
      {more && (
        <Link
          className="link"
          href={address({ growth: w.tab, kind: w.kind, period: w.period, page: w.page + 1 })}
        >
          Next
        </Link>
      )}
    </nav>
  ) : null;
}
function Kinds({ w, saved = false }: { w: Workspace; saved?: boolean }) {
  return (
    <select
      aria-label={saved ? "Content type" : "Activity type"}
      value={w.kind ?? ""}
      onChange={(e) =>
        router.get(
          address({ growth: w.tab, kind: e.target.value as Kind }),
          {},
          { preserveScroll: true },
        )
      }
    >
      <option value="">{saved ? "All items" : "All activities"}</option>
      {(Object.keys(types) as Kind[])
        .filter((k) => w.allowed[k])
        .map((k) => (
          <option key={k} value={k}>
            {saved ? types[k] : names[k]}
          </option>
        ))}
    </select>
  );
}
function Stream({ w }: { w: Workspace }) {
  return !w.stream ? (
    <p className="small">Activity history is not available with the current settings.</p>
  ) : w.stream.items.length ? (
    w.stream.items.map((r) => (
      <div className="between gw-activity" key={r.id}>
        <div>
          <b>{r.title}</b>
          <p className="small">{names[r.kind]}</p>
        </div>
        <NavLink to={r.href}>View</NavLink>
      </div>
    ))
  ) : (
    <Empty>{w.kind ? "No activity matches this filter." : "Nothing to show yet."}</Empty>
  );
}
function Overview({ w, completion }: { w: Workspace; completion: number | null }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const metrics = [
    ["Completed", w.completed],
    ["Avg. score", w.average],
    ["Articles read", w.read],
    ["Saved items", w.savedCount],
  ] as const;
  function toggle(habit: string, checked: boolean) {
    setBusy(true);
    setError("");
    router.put(
      applicationUrl("/dashboard/growth/habits/" + habit),
      { checked, day: w.today },
      {
        preserveScroll: true,
        onError: () => setError("Your change could not be saved. Refresh and try again."),
        onFinish: () => setBusy(false),
      },
    );
  }
  return (
    <>
      <div className="grid g4">
        {metrics.map(([name, value]) => (
          <div className="card" key={name}>
            <div className="stat">
              <strong>{value ?? "—"}</strong>
              <p>{name}</p>
            </div>
          </div>
        ))}
      </div>
      <div className="split gw-top">
        <div className="stack">
          <div className="card">
            <div className="between">
              <h3>Suggested for today</h3>
              <span className="tag green">Make it your own</span>
            </div>
            {(Object.entries(w.suggestions ?? {}) as [Kind, string][]).map(([key, url]) => (
              <div className="between gw-habit" key={key}>
                <label className="row check">
                  <input
                    type="checkbox"
                    checked={w.habits?.includes(key) ?? false}
                    disabled={busy}
                    onChange={(e) => toggle(key, e.target.checked)}
                  />
                  <span>
                    <b>{ideas[key][0]}</b>
                    <span className="small gw-caption">{ideas[key][1]}</span>
                  </span>
                </label>
                <NavLink to={url}>Open</NavLink>
              </div>
            ))}
            {!Object.keys(w.suggestions ?? {}).length && <p>No suggestions available right now.</p>}
            {error && <p role="alert">{error}</p>}
          </div>
          <div className="card">
            <div className="between">
              <h3>Recent activity</h3>
              {w.allowed.activity && (
                <NavLink to={address({ growth: "activity" })}>View all</NavLink>
              )}
            </div>
            <Stream w={w} />
          </div>
          <div className="card">
            <h3>This week</h3>
            <div className="spacer" />
            <div className="week">
              {w.week?.map((day) => {
                const body = (
                  <>
                    <small>{day.day}</small>
                    <b>{day.number}</b>
                    {day.today ? (
                      "Today"
                    ) : day.done ? (
                      <Check className="ico" aria-label="Completed habit" />
                    ) : (
                      "·"
                    )}
                  </>
                );
                return day.href ? (
                  <Link
                    className={"day " + (day.today ? "active" : "")}
                    key={day.date}
                    href={applicationUrl(day.href)}
                  >
                    {body}
                  </Link>
                ) : (
                  <span className={"day " + (day.today ? "active" : "")} key={day.date}>
                    {body}
                  </span>
                );
              })}
            </div>
          </div>
        </div>
        <aside className="sidebar stack">
          {w.allowed.profile && (
            <div className="card">
              <h3>Profile completion</h3>
              <b>{completion == null ? "Unavailable" : completion + "%"}</b>
              {completion != null && (
                <div className="bar">
                  <i style={{ width: Math.min(100, Math.max(0, completion)) + "%" }} />
                </div>
              )}
              <p>Add a few details to help people get to know you.</p>
              <NavLink to="/settings/profile">Edit profile</NavLink>
            </div>
          )}
          {w.allowed.milestones && (
            <div className="card">
              <h3>Your milestones</h3>
              <span className="tag green">
                {w.milestones?.find((x) => x.earned)?.name ?? "Getting started"}
              </span>
              <p>Small wins count.</p>
              <NavLink to={address({ growth: "milestones" })}>View milestones</NavLink>
            </div>
          )}
          <div className="card">
            <h3>Saved content</h3>
            <p>{w.savedCount} items to come back to.</p>
            <NavLink to={address({ growth: "saved" })}>Open saved content</NavLink>
          </div>
        </aside>
      </div>
    </>
  );
}
function Progress({ w }: { w: Workspace }) {
  const high = Math.max(1, ...(w.skills ?? []).map((x) => x.total));
  return (
    <>
      <div className="grid g2">
        <div className="card">
          <div className="between">
            <h3>Challenge progress</h3>
            <select
              aria-label="Period"
              value={w.period}
              onChange={(e) =>
                router.get(
                  address({ growth: "progress", period: e.target.value }),
                  {},
                  { preserveScroll: true },
                )
              }
            >
              <option value="week">This week</option>
              <option value="month">Last 30 days</option>
              <option value="all">All time</option>
            </select>
          </div>
          <div className="chart" role="list" aria-label="Average assessment scores by period">
            {w.buckets?.map((b) => (
              <div
                role="listitem"
                aria-label={b.label + ": " + (b.value === null ? "No score" : b.value + "/10")}
                key={b.label}
              >
                <i style={{ height: Math.max(0, Math.min(100, (b.value ?? 0) * 10)) + "%" }} />
                <small>{b.label}</small>
              </div>
            ))}
          </div>
          <p className="small">
            {w.allowed.scores
              ? "Based on your recorded assessments."
              : "Assessment history is unavailable for this membership."}
          </p>
        </div>
        <div className="card">
          <h3>Skills practice</h3>
          {w.skills?.length ? (
            w.skills.map((sk) => (
              <div className="gw-skill" key={sk.name}>
                <div className="between">
                  <span>{sk.name}</span>
                  <b>{sk.total}</b>
                </div>
                <div className="bar">
                  <i style={{ width: Math.round((sk.total / high) * 100) + "%" }} />
                </div>
              </div>
            ))
          ) : (
            <p>No practice recorded for this period.</p>
          )}
        </div>
      </div>
      <div className="card gw-top">
        <h3>Private evaluation history</h3>
        {w.evaluations?.length ? (
          w.evaluations.map((e, i) => (
            <div className="between gw-eval" key={e.slug + i}>
              <span>{e.title}</span>
              <NavLink to={"/dashboard/daily-challenge/" + encodeURIComponent(e.slug)}>
                {e.score != null
                  ? e.score + "/10"
                  : e.status === "queued"
                    ? "Pending"
                    : e.status === "failed"
                      ? "Failed"
                      : (e.status ?? "Not assessed")}
              </NavLink>
            </div>
          ))
        ) : (
          <p>No evaluations to show.</p>
        )}
        <Paging w={w} more={w.hasMore} />
      </div>
    </>
  );
}
function Saved({ w }: { w: Workspace }) {
  const [list, setList] = useState(false);
  return (
    <>
      <div className="filters">
        <Kinds w={w} saved />
        <button
          type="button"
          aria-label="Grid view"
          aria-pressed={!list}
          className="icon"
          onClick={() => setList(false)}
        >
          <Grid2X2 className="ico" />
        </button>
        <button
          type="button"
          aria-label="List view"
          aria-pressed={list}
          className="icon"
          onClick={() => setList(true)}
        >
          <List className="ico" />
        </button>
      </div>
      {w.stream?.items.length ? (
        <div className={"grid g3 " + (list ? "listmode" : "")}>
          {w.stream.items.map((r, i) => {
            const Icon =
              r.kind === "community" ? MessageCircle : r.kind === "challenge" ? Target : Newspaper;
            return (
              <article className="card article" key={r.id}>
                <Link
                  href={applicationUrl(r.href)}
                  className={"art m" + (i % 5)}
                  aria-label={r.title}
                >
                  {r.media ? (
                    <img className="gw-cover" alt="" loading="lazy" src={applicationUrl(r.media)} />
                  ) : (
                    <span>
                      <Icon className="ico" />
                      {types[r.kind]}
                    </span>
                  )}
                </Link>
                <div className="pad">
                  <span className="tag">{types[r.kind]}</span>
                  <h3>
                    <Link href={applicationUrl(r.href)}>{r.title}</Link>
                  </h3>
                  <p>{r.detail}</p>
                </div>
              </article>
            );
          })}
        </div>
      ) : (
        <Empty>Save something to return to later.</Empty>
      )}
      <Paging w={w} more={w.stream?.hasMore} />
    </>
  );
}
export default function Growth({
  workspace: w,
  member,
}: {
  workspace: Workspace;
  member: { name: string; completion: number | null };
}) {
  return (
    <GrowthLayout>
      <Head title="My Growth" />
      <div className="wrap section gw-workspace">
        <div className="intro">
          <h1>
            {w.tab === "overview"
              ? "Good to see you, " + member.name.trim().split(/\s+/)[0] + "."
              : "My Growth"}
          </h1>
          <p>Your private space to reflect, practice and plan your next steps.</p>
        </div>
        <nav className="tabs" aria-label="My Growth">
          {(Object.keys(tabs) as Tab[]).map((k) => (
            <Link
              key={k}
              href={address({ growth: k })}
              className={w.tab === k ? "violet bold" : "muted"}
              aria-current={w.tab === k ? "page" : undefined}
            >
              {tabs[k]}
            </Link>
          ))}
        </nav>
        {w.locked ? (
          <Empty>This view is not available for your membership or has been disabled.</Empty>
        ) : w.tab === "overview" ? (
          <Overview w={w} completion={member.completion} />
        ) : w.tab === "activity" ? (
          <div className="card">
            <div className="between">
              <h3>Activity history</h3>
              <Kinds w={w} />
            </div>
            <Stream w={w} />
            <Paging w={w} more={w.stream?.hasMore} />
          </div>
        ) : w.tab === "progress" ? (
          <Progress w={w} />
        ) : w.tab === "saved" ? (
          <Saved w={w} />
        ) : (
          <div className="grid g3">
            {w.milestones?.map((m) => (
              <div className="card" key={m.name}>
                <Target aria-hidden="true" className="ico violet" />
                <h3>{m.name}</h3>
                <p>{m.earned ? "Earned" : "Keep learning to earn this milestone."}</p>
              </div>
            ))}
          </div>
        )}
      </div>
    </GrowthLayout>
  );
}
