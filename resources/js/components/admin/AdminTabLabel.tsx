import { Activity, Archive, BookOpen, CalendarDays, BarChart3, CheckCircle2, CircleHelp, ClipboardList, CreditCard, FileText, Folder, Globe, Image, LayoutGrid, Link2, List, MessageSquare, PauseCircle, Scale, Settings2, ShieldCheck, Sparkles, Target, Users, Wallet, type LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';

// Semantic icons shared by admin section navigation; visible labels remain the accessible names.
const icons: Record<string, LucideIcon> = {
    banner: Image, intro: FileText, features: Sparkles, company: Users,
    stats: BarChart3, cta: Target, notes: FileText, experience: BookOpen,
    steps: List, examples: ClipboardList, listing: List, detail: FileText, reports: ClipboardList,
    comparison: LayoutGrid, community: Users, learning: BookOpen, exams: ClipboardList,
    career: CalendarDays, 'ai-support': Sparkles, actions: CreditCard, 'profile-import': Users,
    navigation: List, 'monthly-plan-payments': CreditCard, 'cancel-your-plan': PauseCircle,
    'payment-and-access-issues': Wallet, 'consumer-rights': Scale,
    terms: Scale, privacy: ShieldCheck, public: Globe, metadata: FileText, body: BookOpen,
    sources: Link2, publication: CheckCircle2, bank: ClipboardList, settings: Settings2,
    options: Users, sets: Folder, questions: CircleHelp, overview: LayoutGrid, plans: Wallet,
    members: Users, schedule: CalendarDays, content: FileText, ai: Sparkles, history: Activity,
    all: LayoutGrid, active: CheckCircle2, draft: FileText, paused: PauseCircle, archived: Archive,
    activity: Activity, resources: Folder, references: BookOpen, comments: MessageSquare,
    'public pages': Globe, 'public website': Globe, 'member pages': Users, 'member workspaces': Users,
    account: Users, security: ShieldCheck, authentication: ShieldCheck,
    'public & company': Globe, 'ai & career': Sparkles, 'trends & events': CalendarDays,
    'daily challenge': ClipboardList, 'exams & simulators': ClipboardList, 'member workspace': Users,
    'help & support': CircleHelp, 'legal & essential': Scale,
    'authentication & onboarding': ShieldCheck, 'account & billing': Wallet,
};

export function AdminTabLabel({ icon, children }: { icon: string; children: ReactNode }) {
    const Icon = icons[icon.toLowerCase()] ?? LayoutGrid;
    return <span className="pm-admin-tab-label"><Icon aria-hidden="true" focusable="false"/><span>{children}</span></span>;
}
