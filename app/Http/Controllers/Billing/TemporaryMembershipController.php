<?php

namespace App\Http\Controllers\Billing;

use App\Domain\Billing\Actions\SetTemporaryMembership;
use App\Domain\Billing\Queries\CurrentMemberPlan;
use App\Http\Controllers\Controller;
use App\Http\Controllers\Onboarding\OnboardingController;
use App\Support\Admin\PublicPageContent;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;
use Inertia\Inertia;
use Inertia\Response;

final class TemporaryMembershipController extends Controller
{
    public function publicPricing(Request $request, OnboardingController $onboarding, \App\Http\Controllers\PublicSite\HomeController $original): Response
    {
        if ($request->query('view') === 'checkout') {
            return app(MemberBillingViews::class)->checkout($request, $onboarding, guest: true);
        }
        if ($request->query('view') !== 'membership') {
            return $original->pricing($onboarding);
        }

        $plans = $onboarding->catalog();
        $entry = collect($plans)->firstWhere('code', 'free');

        return Inertia::render('billing/GrowthMembership', [
            'plans' => $plans,
            'plan' => $entry === null ? null : ['name' => $entry['name'], 'code' => $entry['code']],
            'content' => PublicPageContent::membershipComparison(),
            'guest' => true,
        ]);
    }

    public function index(Request $request, OnboardingController $onboarding, CurrentMemberPlan $current): Response
    {
        if ($screen = app(MemberBillingViews::class)->render($request, $onboarding, $current)) {
            return $screen;
        }
        if ((! $request->filled('view') || $request->query('view') === 'membership') && ! $request->session()->get('errors')?->has('plan') && ! $request->session()->get('errors')?->has('months')) {
            $plans = $onboarding->catalog();
            $code = $current->code($request->user());
            $name = collect($plans)->firstWhere('code', $code)['name'] ?? \App\Models\Plan::query()->where('code', $code)->value('name') ?? ucfirst($code);

            return Inertia::render('billing/GrowthMembership', [
                'plans' => $plans,
                'plan' => ['code' => $code, 'name' => $name],
                'content' => PublicPageContent::membershipComparison(),
                'currentPlanCode' => $code,
            ]);
        }
        if ($request->query('view') !== 'plans' && ! $request->session()->get('errors')?->has('plan') && ! $request->session()->get('errors')?->has('months')) {
            return Inertia::render('billing/PlanUsage', app(\App\Domain\Billing\Queries\MemberPlanUsage::class)->forMember($request->user()));
        }
        $plans = $onboarding->catalog();
        $code = $current->code($request->user());
        return Inertia::render('billing/Membership', [
            'plans' => $plans, 'previewPlans' => $onboarding->previewCatalog(),
            'checkoutConfigured' => app(\App\Domain\Billing\Payments\Services\PaymentGatewayManager::class)->ready(),
            'content' => PublicPageContent::membershipComparison(),
            'currentPlan' => $code,
            'currentPlanName' => collect($plans)->firstWhere('code', $code)['name'] ?? \App\Models\Plan::query()->where('code', $code)->value('name') ?? ucfirst($code),
            'temporaryAccessEnabled' => SetTemporaryMembership::switchingEnabled(),
        ]);
    }

    public function update(Request $request, SetTemporaryMembership $action): RedirectResponse
    {
        abort_unless(SetTemporaryMembership::switchingEnabled(), 403);
        $data = $request->validate([
            'plan' => ['required', Rule::in(array_column(app(OnboardingController::class)->catalog(), 'code'))],
            'months' => ['required_unless:plan,free', 'nullable', 'integer', 'min:1', 'max:60'],
        ]);
        $action->execute($request->user(), $data['plan'], isset($data['months']) ? (int) $data['months'] : null);

        return to_route('dashboard')->with('status', 'Membership access updated. No payment was collected.');
    }
}
