import { Star } from 'lucide-react';

/** One aggregate star, filled by average / 5, with up to two decimal places. */
export function RatingStars({ rating, size = 17, showValue = true }: { rating: number | null; size?: number; showValue?: boolean }) {
    const rated = rating !== null && Number.isFinite(rating) && rating > 0;
    const value = rated ? Math.round(Math.min(5, rating) * 100) / 100 : 0;
    const fill = value / 5 * 100;
    const label = rated ? `${value} out of 5 stars` : 'Not rated yet';
    return <span className="pm-review-rating" role="img" aria-label={label} title={label}>
        <span className="pm-review-stars" aria-hidden="true"><span className="pm-review-star"><Star size={size}/>{fill > 0 && <Star size={size} fill="currentColor" className="pm-review-star-fill" style={{clipPath: `inset(0 ${100-fill}% 0 0)`}}/>}</span></span>
        {showValue && <strong className="pm-review-rating-value" aria-hidden="true">{rated ? value : 'Not rated yet'}</strong>}
    </span>;
}
