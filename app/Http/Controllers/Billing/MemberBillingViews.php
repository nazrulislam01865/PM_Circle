<?php

namespace App\Http\Controllers\Billing;

use App\Domain\Billing\Payments\Services\PaymentGatewayManager;
use App\Domain\Billing\Queries\CurrentMemberPlan;
use App\Http\Controllers\Onboarding\OnboardingController;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Inertia\Inertia;
use Inertia\Response;

/** Read-only screens on the existing verified member route. Never open or settle an order. */
final class MemberBillingViews
{
    private const ORDER_COLUMNS = ['uuid', 'product_type', 'amount_minor', 'currency', 'status', 'created_at'];

    public function checkout(Request $request, OnboardingController $onboarding, bool $guest = false): Response
    {
        $code = $request->query('plan');
        $plan = is_string($code) && $code !== 'free'
            ? collect($onboarding->catalog())->firstWhere('code', $code)
            : null;
        $selectedMonths = $request->integer('months');

        return Inertia::render('billing/MemberBilling', [
            'view' => 'checkout', 'selectedPlan' => $plan, 'selectedMonths' => $selectedMonths, 'guest' => $guest,
            'checkoutConfigured' => ! $guest && app(PaymentGatewayManager::class)->ready(),
            'planChanges' => $guest ? null : app(\App\Domain\Billing\Payments\Services\MemberPlanChanges::class)->summary($request->user()),
        ]);
    }

    public function render(Request $request, OnboardingController $onboarding, CurrentMemberPlan $current): ?Response
    {
        $view = $request->query('view');

        if ($view === 'checkout') {
            return $this->checkout($request, $onboarding);
        }

        if ($view === 'checkout-result') {
            $reference = $request->query('order');
            $order = is_string($reference) && Str::isUuid($reference)
                ? DB::table('payment_orders')->where('user_id', $request->user()->id)
                    ->where('uuid', $reference)->first(self::ORDER_COLUMNS)
                : null;

            return Inertia::render('billing/MemberBilling', ['view' => $view, 'order' => $order]);
        }

        if ($view !== 'billing') {
            return null;
        }

        $plan = $current->details($request->user());
        $orders = DB::table('payment_orders')->where('user_id', $request->user()->id)
            ->orderByDesc('created_at')->orderByDesc('id')
            ->simplePaginate(10, self::ORDER_COLUMNS, 'page', min(10000, max(1, $request->integer('page', 1))));

        return Inertia::render('billing/MemberBilling', [
            'view' => $view, 'orders' => $orders->items(), 'page' => $orders->currentPage(),
            'hasMore' => $orders->hasMorePages(),
            'currentPlan' => [
                'name' => \App\Models\Plan::query()->where('code', $plan['code'])->value('name') ?? ucfirst($plan['code']),
                'source' => $plan['source'], 'ends_at' => $plan['ends_at'],
                'status' => $plan['status'],
            ],
        ]);
    }
}
