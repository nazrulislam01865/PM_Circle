<?php

namespace App\Http\Controllers\Admin;

use App\Domain\Billing\Actions\PlanCatalogPublication;
use App\Domain\Billing\Queries\ModuleAccessHistory;
use App\Http\Controllers\Controller;
use App\Models\Plan;
use App\Support\Admin\StaffAccess;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

final class PlanCatalogController extends Controller
{
    public function create(Request $request): RedirectResponse
    {
        $data = $request->validate([
            'code' => ['required', 'string', 'regex:/^[a-z][a-z0-9_]{1,11}$/D', Rule::notIn(['admin', 'staff', 'guest', 'premium', 'free', 'plus', 'pro', 'all', 'none', 'default', 'member', 'public', 'system', 'anonymous', 'constructor', 'prototype']), Rule::unique('plans', 'code')],
            'name' => ['required', 'string', 'max:40'], 'source_plan' => ['nullable', 'string', 'exists:plans,code'],
            'reason' => ['required', 'string', 'max:500'],
        ]);
        try {
            DB::transaction(function () use ($data, $request) {
                $source = isset($data['source_plan']) ? Plan::where('code', $data['source_plan'])->lockForUpdate()->firstOrFail() : null;
                $plan = Plan::create(['code' => $data['code'], 'name' => $data['name'], 'benefits' => $source?->benefits ?? [],
                    'signup_badge' => $source?->signup_badge, 'signup_visible' => false, 'active' => false]);
                if ($source) {
                    foreach (PlanCatalogPublication::terms($source) as $term) {
                        if ($source->code === 'free') {
                            continue;
                        }
                        $plan->prices()->create($term->only(['months', 'amount_minor', 'currency', 'active']) + ['version' => 1]);
                    }
                    // Copy access only into the draft and only for an authorized matrix editor.
                    if (StaffAccess::allows($request->user(), 'member_access.manage') && StaffAccess::allows($request->user(), 'member_access.view')) {
                        ModuleAccessHistory::clonePlanDraft($source->code, $plan->code, (int) $request->user()->id);
                    }
                }
                PlanCatalogPublication::record($plan, (int) $request->user()->id, $source ? 'clone' : 'create', $data['reason']);
            }, 3);
        } catch (UniqueConstraintViolationException $exception) {
            if (! Plan::where('code', $data['code'])->exists()) {
                throw $exception;
            }
            throw ValidationException::withMessages(['code' => 'That plan code is already reserved.']);
        }

        return back()->with('status', 'Draft created. Review its card, pricing, module access and AI limits before publishing.');
    }

    public function history(string $plan): JsonResponse
    {
        $record = Plan::where('code', $plan)->firstOrFail(['id']);

        return response()->json(['revisions' => DB::table('plan_catalog_revisions')->where('plan_id', $record->id)->orderByDesc('revision')
            ->limit(20)->get(['revision', 'action', 'reason', 'created_at', 'actor_id'])]);
    }

    public function state(Request $request, string $plan): RedirectResponse
    {
        $data = $request->validate(['action' => ['required', Rule::in(['publish', 'retire', 'restore'])],
            'reviewed' => ['accepted'], 'expected_revision' => ['required', 'integer', 'min:0'],
            'revision' => ['required_if:action,restore', 'nullable', 'integer', 'min:0'], 'reason' => ['required', 'string', 'max:500']]);
        DB::transaction(function () use ($plan, $data, $request) {
            $record = Plan::where('code', $plan)->lockForUpdate()->firstOrFail();
            if ($record->code === 'free') {
                throw ValidationException::withMessages(['action' => 'Free is the permanent fallback and cannot be retired or replaced.']);
            }
            PlanCatalogPublication::checkRevision($record, (int) $data['expected_revision']);
            if ($data['action'] === 'publish') {
                if ($record->active) {
                    throw ValidationException::withMessages(['action' => 'This plan is already published.']);
                }
                if (! PlanCatalogPublication::terms($record)->contains(fn ($p) => $p->active && $p->currency === 'BDT' && $p->months >= 1 && $p->months <= 60 && $p->amount_minor >= 0 && $p->amount_minor <= 100000000)) {
                    throw ValidationException::withMessages(['action' => 'Add at least one available term before publishing. A zero-price term is for administrator assignment only.']);
                }
                $record->forceFill(['active' => true, 'first_published_at' => $record->first_published_at ?? now()])->save();
            } elseif ($data['action'] === 'retire') {
                if (! $record->active) {
                    throw ValidationException::withMessages(['action' => 'Only a published plan can be retired.']);
                }
                $record->forceFill(['active' => false, 'first_published_at' => $record->first_published_at ?? now()])->save();
            } else {
                PlanCatalogPublication::restore($record, (int) $data['revision']);
            }
            PlanCatalogPublication::record($record, (int) $request->user()->id, $data['action'], $data['reason']);
        }, 3);

        return back()->with('status', match ($data['action']) {
            'publish' => 'Plan published. Checkout and feature policies are unchanged.',
            'retire' => 'Plan retired from new signups and purchases. Existing terms keep their end dates.',
            default => 'Catalog details and prices restored. Memberships and feature policies were not changed.',
        });
    }
}
