<?php

namespace App\Http\Controllers\Billing;

use App\Domain\AI\Billing\AiCheckoutService;
use App\Domain\AI\Billing\AiPaymentFreeRefill;
use App\Domain\AI\Support\AiFailure;
use App\Domain\Billing\Payments\PaymentFailure;
use App\Domain\Billing\Payments\Services\PaymentCheckoutService;
use App\Domain\Billing\Payments\Services\PaymentGatewayManager;
use App\Http\Controllers\Controller;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;

final class AiCreditCheckoutController extends Controller
{
    public function packages(Request $request, PaymentGatewayManager $gateways, AiPaymentFreeRefill $refills): JsonResponse
    {
        $plan = app(\App\Domain\Billing\Queries\CurrentMemberPlan::class)->details($request->user());
        $eligible = \App\Domain\Billing\Queries\ModuleAccess::refill($plan);
        $paymentFree = AiPaymentFreeRefill::enabled();
        $providers = $eligible ? ($paymentFree ? AiPaymentFreeRefill::PROVIDERS : $gateways->aiRefillProviders()) : [];
        $remaining = $paymentFree && $eligible ? $refills->remaining((int) $request->user()->id) : 0;

        return response()->json(['enabled' => $eligible && ($paymentFree ? $remaining > 0 : $providers !== []),
            'eligible' => $eligible, 'payment_free' => $paymentFree, 'remaining_refills' => $remaining,
            'provider' => $providers[0] ?? null, 'providers' => $providers,
            'packages' => \App\Domain\Billing\Policies\FreeRelease::active() ? [] : AiPaymentFreeRefill::packages()->orderBy('price_minor')->orderBy('id')
                ->get(['id', 'code', 'title', 'credits', 'price_minor', 'currency', 'expires_after_days'])]);
    }

    public function refill(Request $request, AiPaymentFreeRefill $refills): JsonResponse
    {
        $data = $request->validate([
            'package_id' => ['required', 'integer', 'min:1'],
            'client_request_key' => ['required', 'uuid'],
            'provider' => ['required', Rule::in(AiPaymentFreeRefill::PROVIDERS)],
        ]);
        try {
            return response()->json($refills->redeem($request->user(),
                $data['package_id'], strtolower($data['client_request_key']), $data['provider']));
        } catch (AiFailure $e) {
            return response()->json(['code' => $e->safeCode], $e->httpStatus);
        }
    }

    public function checkout(Request $request, AiCheckoutService $service): JsonResponse
    {
        $data = $request->validate([
            'package_id' => ['required', 'integer', 'min:1'],
            'client_request_key' => ['required', 'uuid'],
            'provider' => ['nullable', 'in:bkash,sslcommerz'],
        ]);
        try {
            return response()->json($service->checkout($request->user(),
                $data['package_id'], $data['client_request_key'], $data['provider'] ?? null), 202);
        } catch (AiFailure|PaymentFailure $e) {
            return response()->json(['code' => $e->safeCode], $e->httpStatus);
        }
    }

    public function order(Request $request, string $uuid, PaymentCheckoutService $checkout): JsonResponse
    {
        $central = DB::table('payment_orders')->where('uuid', $uuid)
            ->where('user_id', $request->user()->id)->where('product_type', 'ai_credit')->exists();
        if ($central) {
            return response()->json($checkout->orderForMember($request->user(), $uuid));
        }
        // Read-only compatibility for orders stored before central billing migration.
        $row = DB::table('ai_credit_orders')->where('order_uuid', $uuid)
            ->where('user_id', $request->user()->id)->first();
        abort_unless($row, 404);
        return response()->json(['order_id' => $row->order_uuid, 'status' => $row->status,
            'amount_minor' => $row->amount_minor, 'currency' => $row->currency,
            'package' => json_decode($row->package_snapshot_json, true),
            'verified_at' => $row->verified_at]);
    }

    public function webhook(Request $request, string $provider, AiCheckoutService $service): JsonResponse
    {
        try {
            $service->acceptWebhook($provider, $request->getContent(), $request->headers->all());
            return response()->json(['received' => true]);
        } catch (AiFailure|PaymentFailure $e) {
            return response()->json(['code' => $e->safeCode], $e->httpStatus);
        }
    }
}
