export const planCodes = ['free', 'plus', 'pro'] as const;
export type PlanCode = string;
export type PaidPlan = string;
export type Duration = { code: PlanCode; months: number; amount_minor: number; currency: string; active: boolean };
export type SignupPlan = { catalog_revision?: number; first_published_at?: string | null; code: PlanCode; name: string; benefits: string[] | null; active: boolean; signup_visible: boolean; signup_badge: string | null };
export const durationLabel = (months: number) => `${months} ${months === 1 ? 'month' : 'months'}`;
export const planName = (code: PlanCode, plans: SignupPlan[]) => plans.find(plan => plan.code === code)?.name ?? code.toUpperCase();
export const availableDurations = (code: PlanCode, prices: Duration[]) => prices.filter(row => row.code === code && row.active).sort((a, b) => a.months - b.months);
