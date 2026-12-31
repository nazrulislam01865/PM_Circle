import { ProgressReason } from "@/components/learning/CourseUpdates";
import type { ProgressReasonData } from "@/types/learning";
import { Head, Link, router } from "@inertiajs/react";
import { Bookmark, BookOpen, Grid2X2, List, Target, Newspaper, MessageCircle } from "lucide-react";
import { useState, type ReactNode } from "react";
import { applicationUrl } from "@/lib/application-url";
import { GrowthLayout } from "@/layouts/pm/GrowthLayout";
import "./growth-workspace.css";
import { WeekCalendar } from "@/components/growth/WeekCalendar";

type Tab = "overview" | "activity" | "progress" | "saved" | "milestones";
type Kind = "challenge" | "news" | "community";
/** Saved content also holds bookmarks that never appear in the activity history. */
type SavedKind = Kind | "insight" | "course" | "path";
type Filters = { growth: Tab; kind?: Exclude<SavedKind, "path"> | null; period?: string; page?: number };
type Entry = {
  id: string;
  href: string;
  media: string | null;
  kind: SavedKind;
  title: string;
  detail: string;
  date: string;
  topic?: string | null;
  level?: string | null;
  minutes?: number | null;
};
type WeekDay = {
  day: string;
  date: string;
  number: number;
  today: boolean;
  done: boolean;
  closed?: boolean;
  href: string | null;
};
type Workspace = {
  tab: Tab;
  allowed: Record<string, boolean>;
  period: "week" | "month" | "all";
  kind: Exclude<SavedKind, "path"> | null;
  page: number;
  today: string;
  locked?: boolean;
  completed?: number | null;
  read?: number | null;
  savedCount?: number;
  continueCourse?: { title: string; href: string; percent: number; completed: number; total: number; lesson: { title: string; minutes: number | null } | null; reason?: ProgressReasonData | null } | null;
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
const types: Record<SavedKind, string> = {
  challenge: "Challenges",
  news: "Articles",
  community: "Community posts",
  insight: "Insights",
  course: "Courses",
  path: "Courses",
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
const careerCards = [
  { permission: "resumeBuilder", title: "AI Resume Builder", summary: "Build, review and update a private resume draft using your profile.", href: "/dashboard/resume-assistant", action: "Open AI Resume Builder" },
  { permission: "interviewPrep", title: "AI Interview Prep", summary: "Practice for a job with a sample or your own job description.", href: "/interview-preparation", action: "Open AI Interview Prep" },
  { permission: "aiUsage", title: "AI Usage", summary: "Check AI credits, token details and your reset date.", href: "/membership?view=usage", action: "View AI Usage" },
  { permission: "myLearning", title: "My Learning", summary: "Find enrolled courses, certificates, saved passages and notes.", href: "/dashboard/learning/my-learning", action: "Open My Learning" },
] as const;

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
          address({ growth: w.tab, kind: e.target.value as Exclude<SavedKind, "path"> }),
          {},
          { preserveScroll: true, preserveState: true },
        )
      }
    >
      <option value="">{saved ? "All items" : "All activities"}</option>
      {(saved ? (["challenge", "news", "community", "insight", "course"] as const) : (["challenge", "news", "community"] as const))
        .filter((k) => saved
          ? ({ challenge: w.allowed.challengeSaved, news: w.allowed.news, community: w.allowed.postSaved, insight: w.allowed.insightSaved, course: w.allowed.savedCourses })[k]
          : w.allowed[k])
        .map((k) => (
          <option key={k} value={k}>
            {saved ? types[k] : names[k as Kind]}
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
          <p className="small">{names[r.kind as Kind]}</p>
        </div>
        <NavLink to={r.href}>View</NavLink>
      </div>
    ))
  ) : (
    <Empty>{w.kind ? "No activity matches this filter." : w.tab === "overview" ? "Your journey starts here." : "Nothing to show yet."}</Empty>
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
      {w.continueCourse && (
        <section className="gw-continue between" aria-labelledby="gw-continue-title">
          <div>
            <span className="tag green">Pick up where you left off</span>
            <h2 id="gw-continue-title">{w.continueCourse.title}</h2>
            {w.continueCourse.lesson?.title && (
              <p>{w.continueCourse.lesson.title}{w.continueCourse.lesson.minutes != null && w.continueCourse.lesson.minutes > 0 ? " · " + w.continueCourse.lesson.minutes + " min lesson" : ""}</p>
            )}
            <progress aria-label={w.continueCourse.percent + " percent completed"} value={w.continueCourse.percent} max={100} />
            <p className="small">{w.continueCourse.completed} of {w.continueCourse.total} lessons completed</p>
            <ProgressReason reason={w.continueCourse.reason} />
          </div>
          <Link className="btn" href={applicationUrl(w.continueCourse.href)}>Continue learning</Link>
        </section>
      )}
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
            <WeekCalendar title="Your calendar" todayLabel="Today" reload="workspace"
              days={(w.week ?? []).map((day) => ({ date: day.date, number: day.number, today: day.today, done: day.done, closed: day.closed, href: day.href ? applicationUrl(day.href) : null }))} />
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
              <p className="gw-profile-copy">Add a few details to help people get to know you.</p>
              <NavLink to="/settings/profile?tab=edit">Edit profile</NavLink>
            </div>
          )}
          {careerCards.filter((card) => w.allowed[card.permission]).map((card) => (
            <div className="card" key={card.permission}>
              <h3>{card.title}</h3>
              <p>{card.summary}</p>
              <NavLink to={card.href}>{card.action}</NavLink>
            </div>
          ))}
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
          <div className="card gw-saved-summary">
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
      <section className="card gw-top" aria-labelledby="gw-evaluation-title">
        <h3 id="gw-evaluation-title">Private evaluation history</h3>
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
      </section>
    </>
  );
}
function SavedVisual({ item, index }: { item: Entry; index: number }) {
  const [failed, setFailed] = useState(false);
  const Icon = item.kind === "community" ? MessageCircle : item.kind === "challenge" ? Target : item.kind === "course" || item.kind === "path" ? BookOpen : Newspaper;
  if (item.kind === "community" && (!item.media || failed)) return null;
  return (
    <Link href={applicationUrl(item.href)} className={"art m" + (index % 5)} aria-label={item.title}>
      {item.media && !failed ? (
        <img className="gw-cover" alt="" loading="lazy" src={applicationUrl(item.media)} onError={() => setFailed(true)} />
      ) : (
        <span aria-hidden="true"><Icon className="ico" />{item.topic || types[item.kind]}</span>
      )}
    </Link>
  );
}

function SavedCard({ item, index, removing, onRemove }: { item: Entry; index: number; removing: string | null; onRemove: () => void }) {
  const post = item.kind === "community";
  const cover = <SavedVisual item={item} index={index} />;
  const control = (
    <button type="button" className="icon" disabled={removing !== null}
      aria-busy={removing === item.id} aria-label={"Remove " + item.title + " from saved content"} onClick={onRemove}>
      <Bookmark className="ico violet" fill="currentColor" aria-hidden="true" />
    </button>
  );
  return (
    <article className={"card gw-saved-card gw-saved-" + item.kind + (post ? " post" : " article")}>
      {!post && cover}
      <div className="between gw-saved-heading">
        <div className="chiprow">
          {post && <span className="tag">Community post</span>}
          {(!post || item.topic) && <span className={post ? "tag ink" : "tag"}>{item.topic || types[item.kind]}</span>}
        </div>
        {control}
      </div>
      <h3><Link href={applicationUrl(item.href)}>{item.title}</Link></h3>
      {item.detail && <p className={post ? "body" : undefined}>{item.detail}</p>}
      {(item.kind === "challenge" || item.kind === "course" || item.kind === "path") && (item.level || item.minutes != null) && (
        <div className="meta">{[item.level, item.minutes != null && item.minutes > 0 ? item.minutes + " min" : null].filter(Boolean).join(" · ")}</div>
      )}
      {post && cover}
    </article>
  );
}

function Saved({ w }: { w: Workspace }) {
  const [list, setList] = useState(false);
  const [removing, setRemoving] = useState<string | null>(null);
  const [feedback, setFeedback] = useState("");
  const [failed, setFailed] = useState(false);
  const remove = async (entry: Entry) => {
    if (removing) return;
    setRemoving(entry.id);
    setFeedback("");
    setFailed(false);
    const done = () => setFeedback("Removed from saved content.");
    const fail = () => { setFailed(true); setFeedback("Could not remove this item. Try again."); };
    const finish = () => setRemoving(null);
    if (entry.kind === "challenge") {
      const id = entry.id.split(":")[1];
      if (!/^\d+$/.test(id ?? "")) { fail(); finish(); return; }
      router.delete(applicationUrl("/scenarios/" + id + "/bookmark"), {
        only: ["workspace"], preserveScroll: true, preserveState: true,
        onSuccess: page => page.component === "account/Growth" ? done() : fail(),
        onError: fail, onFinish: finish,
      });
      return;
    }
    if (entry.kind === "course" || entry.kind === "path") {
      const slug = entry.href.split("/").pop() ?? "";
      router.delete(applicationUrl((entry.kind === "course" ? "/learning/courses/" : "/learning/") + slug + "/save"), {
        only: ["workspace"], preserveScroll: true, preserveState: true,
        onSuccess: page => page.component === "account/Growth" ? done() : fail(),
        onError: fail, onFinish: finish,
      });
      return;
    }
    try {
      const endpoint = entry.href + (entry.kind === "news" || entry.kind === "insight" ? "/bookmark" : "/save");
      const response = await fetch(applicationUrl(endpoint), {
        method: "DELETE", credentials: "same-origin", redirect: "error",
        headers: { Accept: "application/json", "X-Requested-With": "XMLHttpRequest",
          "X-CSRF-TOKEN": document.querySelector<HTMLMetaElement>('meta[name="csrf-token"]')?.content ?? "" },
      });
      if (!response.ok || (await response.json()).saved !== false) throw new Error("Not removed");
      done();
      router.reload({ only: ["workspace"], onFinish: finish });
    } catch {
      fail();
      finish();
    }
  };
  return (
    <>
      {(w.allowed.savedCourses || w.allowed.myLearning) && <div className="notice gw-saved-links">
        {w.allowed.savedCourses && <NavLink to="/saved-courses">Saved courses</NavLink>}
        {w.allowed.savedCourses && w.allowed.myLearning && <span aria-hidden="true">·</span>}
        {w.allowed.myLearning && <NavLink to="/dashboard/learning/my-learning?view=notes">Highlights, notes and cue cards</NavLink>}
      </div>}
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
      {feedback && <p role={failed ? "alert" : "status"} className="notice">{feedback}</p>}
      {w.stream?.items.length ? (
        <div className={"grid g3 " + (list ? "listmode" : "")}>
          {w.stream.items.map((item, index) => (
            <SavedCard key={item.id} item={item} index={index} removing={removing} onRemove={() => void remove(item)} />
          ))}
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
      <div className="wrap section gw-workspace" data-growth-tab={w.tab}>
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
              preserveScroll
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
            {!w.milestones?.length && <Empty>No milestones are available right now.</Empty>}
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
