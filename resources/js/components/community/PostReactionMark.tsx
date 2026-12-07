import { ReactionGlyph, useReactionOptions, type ReactionType } from '@/components/home/HomeEngagement';

export function ReactionMark({ type, size = 18 }: { type: ReactionType; size?: number }) {
    const options = useReactionOptions(true);
    const option = options.find(item => item.type === type);
    if (!option) return null;
    return <span className={`pm-post-reaction-icon is-${type}`} title={option.label}
        aria-label={`${option.label} reaction`}><ReactionGlyph type={type} size={size}/></span>;
}

