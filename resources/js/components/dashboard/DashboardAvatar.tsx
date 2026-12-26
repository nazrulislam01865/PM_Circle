import { applicationUrl } from '@/lib/application-url';
import { Avatar } from '@/components/pm/Avatar';

/** Reuse the shared avatar component, with the higher-resolution approved dashboard sample. */
export function DashboardAvatar({ name, size, demo = false, src, eager = false }: { name: string; size: number; demo?: boolean; src?: string | null; eager?: boolean }) {
    const portraits: Record<string, string> = { 'Sara Ahmed': 'sara', 'Priya Nair': 'priya', 'Daniel Chen': 'daniel' };
    if (src || !demo || !portraits[name]) return <Avatar name={name} size={size} src={src} eager={eager}/>;
    return <span className="pm-avatar" aria-label={name} style={{ width: size, height: size }}><img src={applicationUrl(`/images/dashboard/${portraits[name]}.webp`)} alt="" width={size} height={size} style={{width:'100%',height:'100%',objectFit:'cover'}}/></span>;
}
