<?php

namespace App\Http\Controllers\Admin;

use App\Domain\Billing\Actions\SetTemporaryMembership;
use App\Domain\Billing\Actions\MembershipLifecycle;
use App\Models\PlanPrice;
use App\Domain\Billing\Queries\MembershipCatalog;
use App\Domain\Billing\Queries\MembershipDirectory;
use App\Domain\Billing\Queries\MembershipSettings;
use App\Domain\AI\Services\AiAllowancePolicy;
use App\Http\Controllers\Controller;
use App\Models\Plan;
use App\Models\User;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;
use Inertia\Response;

final class MembershipValidityController extends Controller
{
    public function index(Request $request, MembershipCatalog $catalog): Response
    {
        $data = $request->validate([
            'member_id' => ['nullable', 'integer', 'min:1'],
            'q' => ['nullable', 'string', 'max:80'],
            'view' => ['nullable', Rule::in(['plans', 'members'])],
            'plan_filter' => ['nullable', Rule::in(['free', 'plus', 'pro'])],
            'source_filter' => ['nullable', Rule::in(['none', 'subscription', 'complimentary'])],
            'status_filter' => ['nullable', Rule::in(['current', 'expiring', 'none'])],
            'after_id' => ['nullable', 'integer', 'min:1'],
            'after_name' => ['required_with:after_id', 'nullable', 'string', 'max:255'],
        ]);
        $memberId = $data['member_id'] ?? null;
        $search = trim($data['q'] ?? '');
        $view = $data['view'] ?? ($memberId ? 'members' : 'combined');
        $filters = ['plan_filter' => $data['plan_filter'] ?? '', 'source_filter' => $data['source_filter'] ?? '', 'status_filter' => $data['status_filter'] ?? ''];
        $after = (int) ($data['after_id'] ?? 0);
        $afterName = $data['after_name'] ?? '';
        $matches = null;
        $loadMatches = function () use (&$matches, $search, $filters, $after, $afterName, $view) {
            return $matches ??= $view === 'plans' ? [] : $this->searchMembers($search, $filters, $after, $afterName);
        };

        return Inertia::render('admin/MembershipValidity', [
            // Lazy evaluation keeps member-only partial visits from reloading the catalog.
            'prices' => fn () => $catalog->durations(),
            'member' => fn () => $view !== 'plans' && $memberId ? $this->selectedMember((int) $memberId) : null,
            'memberId' => $memberId,
            'memberMatches' => fn () => array_slice($loadMatches(), 0, 20),
            'nextMemberId' => fn () => count($loadMatches()) > 20 ? (int) $loadMatches()[19]->id : null,
            'nextMemberName' => fn () => count($loadMatches()) > 20 ? $loadMatches()[19]->name : null,
            'filters' => $filters, 'view' => $view, 'afterId' => $after, 'afterName' => $afterName,
            'allowances' => fn () => $view === 'members' ? null : AiAllowancePolicy::amounts(AiAllowancePolicy::current()),
            'search' => $search,
            'signupPlans' => fn () => $catalog->plans(),
            'complimentaryEnabled' => fn () => SetTemporaryMembership::enabled(),
            'complimentaryHonoured' => SetTemporaryMembership::honoursExistingGrants(),
            'adminGrantsEnabled' => fn () => SetTemporaryMembership::adminGrantsEnabled(),
        ]);
    }

    private function selectedMember(int $id): ?object
    {
        $member = MembershipDirectory::members($id)->first();
        if ($member) {
            $member->history = DB::table('membership_events')->where('user_id', $id)->orderByDesc('id')->limit(20)
                ->get(['id', 'source', 'action', 'reason', 'actor_id', 'created_at']);
        }
        return $member;
    }

    private function searchMembers(string $search, array $filters, int $after, string $afterName): array
    {
        if (mb_strlen($search) < 2 && ! ctype_digit($search) && ! array_filter($filters)) return [];
        $needle = '%'.str_replace(['!', '%', '_'], ['!!', '!%', '!_'], mb_strtolower($search)).'%';
        return MembershipDirectory::members()
            ->when($search !== '', fn ($query) => $query->where(function ($query) use ($search, $needle): void {
                $query->whereRaw("LOWER(name) LIKE ? ESCAPE '!'", [$needle])->orWhereRaw("LOWER(email) LIKE ? ESCAPE '!'", [$needle]);
                if (ctype_digit($search) && strlen($search) <= 18) $query->orWhere('id', (int) $search);
            }))
            ->when($filters['plan_filter'] !== '', fn ($q) => $q->where('effective_plan', $filters['plan_filter']))
            ->when($filters['source_filter'] !== '', fn ($q) => $q->where('effective_source', $filters['source_filter']))
            ->when($filters['status_filter'] === 'current', fn ($q) => $q->whereNotNull('effective_end'))
            ->when($filters['status_filter'] === 'expiring', fn ($q) => $q->where('effective_end', '<=', now('UTC')->addDays(7)))
            ->when($filters['status_filter'] === 'none', fn ($q) => $q->whereNull('effective_end'))
            ->when($after > 0, fn ($q) => $q->where(fn ($q) => $q->where('name', '>', $afterName)
                ->orWhere(fn ($q) => $q->where('name', $afterName)->where('id', '>', $after))))
            ->orderBy('name')->orderBy('id')->limit(21)->get()->all();
    }

    public function saveSignupPlan(Request $request, string $plan): RedirectResponse
    {
        $data = $request->validate([
            'name' => ['required', 'string', 'max:40'],
            'benefits' => ['present', 'array', 'max:12'],
            'benefits.*' => ['nullable', 'string', 'max:200'],
            'signup_badge' => ['nullable', 'string', 'max:40'],
            'signup_visible' => ['required', 'boolean'],
            'active' => ['sometimes', 'boolean'],
        ]);
        // Keep Free available as the fallback registration option. Plan codes and
        // entitlements remain unchanged; hiding a paid card affects signup only.
        DB::transaction(function () use ($plan, $data): void {
            $record = Plan::query()->where('code', $plan)->lockForUpdate()->firstOrFail();
            $record->update([
                'name' => $data['name'],
                'benefits' => array_values(array_filter(array_map(fn ($value) => trim((string) $value), $data['benefits']), fn ($value) => $value !== '')),
                'signup_badge' => $data['signup_badge'] ?? null,
                'signup_visible' => $plan === 'free' || (bool) $data['signup_visible'],
                'active' => $plan === 'free' || (bool) ($data['active'] ?? $record->active),
            ]);
        }, 3);
        Log::notice('Signup plan card updated.', ['actor_id' => $request->user()->id, 'plan' => $plan]);

        return back()->with('status', 'Signup plan saved. Existing membership terms are unchanged.');
    }

    public function saveDuration(Request $request): RedirectResponse
    {
        $data = $request->validate([
            'plan' => ['required', Rule::in(['plus', 'pro'])],
            'months' => ['required', 'integer', 'min:1', 'max:60'],
            // Existing payment gateway accepts BDT minor units up to this ceiling.
            'amount_minor' => ['required', 'integer', 'min:1', 'max:100000000'],
            'active' => ['required', 'boolean'],
        ]);
        DB::transaction(function () use ($data): void {
            $plan = Plan::query()->where('code', $data['plan'])->lockForUpdate()->firstOrFail();
            $prices = $plan->prices()->where('months', $data['months']);
            $latest = (clone $prices)->orderByDesc('version')->first();
            if ($latest && (int) $latest->amount_minor === (int) $data['amount_minor'] && $latest->currency === 'BDT') {
                (clone $prices)->where('id', '!=', $latest->id)->where('active', true)->update(['active' => false]);
                $latest->update(['active' => (bool) $data['active']]);
            } else {
                (clone $prices)->where('active', true)->update(['active' => false]);
                $plan->prices()->create([
                    'months' => $data['months'], 'amount_minor' => $data['amount_minor'], 'currency' => 'BDT',
                    'version' => (int) ($latest?->version ?? 0) + 1, 'active' => (bool) $data['active'],
                ]);
            }
        }, 3);
        Log::notice('Membership duration catalog updated.', ['actor_id' => $request->user()->id, 'plan' => $data['plan'], 'months' => $data['months'], 'active' => $data['active']]);

        return back()->with('status', 'Signup duration saved. Existing membership terms are unchanged.');
    }

    public function updateGrant(Request $request, int $member, MembershipLifecycle $lifecycle): RedirectResponse
    {
        abort_unless(SetTemporaryMembership::adminGrantsEnabled(), 403, 'Complimentary membership administration is disabled.');
        $data = $request->validate([
            'action' => ['sometimes', Rule::in(['adjust', 'grant', 'revoke'])],
            'plan' => ['required_if:action,grant', Rule::in(['plus', 'pro'])],
            'months' => ['required_unless:action,revoke', 'integer', 'min:1', 'max:60'],
            'restart' => ['required_if:action,adjust', 'required_without:action', 'boolean'],
            'extend' => ['sometimes', 'boolean'],
            'expected_revision' => ['required', 'integer', 'min:-1'],
            'reason' => ['required', 'string', 'max:500'],
        ]);
        DB::transaction(function () use ($member, $data, $request, $lifecycle): void {
            abort_unless(SetTemporaryMembership::honoursExistingGrants() && MembershipSettings::enabled('admin_grants', lock: true), 403);
            User::query()->whereKey($member)->where('is_admin', false)->lockForUpdate()->firstOrFail();
            $grant = DB::table('temporary_memberships')->where('user_id', $member)->first();
            MembershipLifecycle::assertRevision($grant, (int) $data['expected_revision']);
            $action = $data['action'] ?? 'adjust';
            $now = now('UTC');
            $hasGrant = $grant && in_array($grant->plan_code, ['plus', 'pro'], true);
            if ($action === 'revoke') {
                abort_unless($hasGrant, 404);
                $values = ['plan_code' => 'free', 'months' => null, 'starts_at' => null, 'ends_at' => null];
            } elseif ($action === 'grant') {
                $price = PlanPrice::query()->whereHas('plan', fn ($q) => $q->where('code', $data['plan'])->where('active', true))
                    ->latestVersion()->where('months', $data['months'])->where('active', true)->exists();
                if (! $price) throw ValidationException::withMessages(['months' => 'This plan duration is unavailable.']);
                $values = ['plan_code' => $data['plan'], 'months' => (int) $data['months'], 'starts_at' => $now,
                    'ends_at' => $now->copy()->addMonthsNoOverflow((int) $data['months'])];
                $action = $hasGrant ? 'switch' : 'grant';
            } else {
                abort_unless($hasGrant, 404);
                $months = (int) $data['months'];
                $restart = (bool) ($data['restart'] ?? false);
                if (! empty($data['extend'])) {
                    $active = $grant->starts_at && $grant->ends_at && Carbon::parse($grant->starts_at, 'UTC')->lte($now)
                        && Carbon::parse($grant->ends_at, 'UTC')->gt($now);
                    $start = $active ? Carbon::parse($grant->starts_at, 'UTC') : $now;
                    $base = $active ? Carbon::parse($grant->ends_at, 'UTC') : $now;
                    $end = $base->copy()->addMonthsNoOverflow($months);
                    $months += $active ? (int) $grant->months : 0;
                    if ($months > 60) throw ValidationException::withMessages(['months' => 'The total complimentary term cannot exceed 60 months.']);
                    $action = 'extend';
                } else {
                    if (! $grant->starts_at && ! $restart) throw ValidationException::withMessages(['restart' => 'Confirm a new activation date for this legacy grant.']);
                    $start = $restart ? $now : Carbon::parse($grant->starts_at, 'UTC');
                    $end = $start->copy()->addMonthsNoOverflow($months);
                    $action = $restart ? 'restart' : 'adjust';
                }
                $values = ['plan_code' => $grant->plan_code, 'months' => $months, 'starts_at' => $start, 'ends_at' => $end];
            }
            $lifecycle->writeComplimentary($member, $grant, $values, (int) $request->user()->id, $action, trim($data['reason']));
        }, 3);

        return back()->with('status', 'Member validity updated. Paid subscriptions are unchanged.');
    }
}
