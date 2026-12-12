import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read = path => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');

test('temporary refills are server controlled, authorized and separately ledgered', () => {
    const service = read('app/Domain/AI/Billing/AiPaymentFreeRefill.php');
    assert.match(read('config/pm-ai.php'), /PM_AI_PAYMENT_FREE_REFILLS', false/);
    assert.match(service, /ModuleAccess::refill\(app\(CurrentMemberPlan::class\)->details\(\$member\)\)/);
    assert.match(service, /lockForUpdate\(\)/);
    assert.match(service, /REFILL_DAILY_LIMIT/);
    assert.match(service, /payment_free_refill/);
    assert.match(service, /\$this->credits->grant\(/);
    assert.doesNotMatch(service, /payment_orders|payment_events|PaymentGatewayManager/);
    assert.match(read('routes/application.php'), /Route::post\('\/ai-refill', \[\$controller, 'refill'\]\)->middleware\('throttle:6,1'\)/);
});

test('existing member screens refresh their shared balance after a temporary refill', () => {
    const panel = read('resources/js/components/exam/PmpAiRefillPanel.tsx');
    assert.match(panel, /paymentFree \? '\/billing\/ai-refill' : '\/billing\/ai-checkout'/);
    assert.match(panel, /crypto.randomUUID\(\)/);
    assert.match(panel, /onRefilled\?\.\(\)/);
    assert.match(read('resources/js/pages/billing/PlanUsage.tsx'), /onRefilled=\{refresh\}/);
    assert.match(read('resources/js/components/exam/PmpWorkspacePanels.tsx'), /onRefilled=\{onRefresh\}/);
});

test('monthly allowances use central policy and recheck paid eligibility before issuing a new grant', () => {
    const service = read('app/Domain/AI/Services/AiSubscriptionGrantService.php');
    assert.match(service, /AiAllowancePolicy::currentPaid\(\)/);
    assert.match(service, /addMonthsNoOverflow/);
    assert.match(service, /beforeGrant: function/);
    assert.match(service, /lockForUpdate\(\)/);
    assert.match(read('app/Domain/AI/Services/AiCreditService.php'), /\$beforeGrant !== null && ! \$beforeGrant\(\)/);
    assert.match(read('routes/console.php'), /Schedule::command\('ai:grant-cycles'\)->everyFifteenMinutes\(\)->withoutOverlapping\(\)/);
    assert.match(read('routes/console.php'), /Schedule::command\('ai:grant-complimentary'\)->everyFifteenMinutes\(\)->withoutOverlapping\(\)/);
});


test('simulation retains both payment methods and real package price without redirecting', () => {
    const service = read('app/Domain/AI/Billing/AiPaymentFreeRefill.php');
    const controller = read('app/Http/Controllers/Billing/AiCreditCheckoutController.php');
    const panel = read('resources/js/components/exam/PmpAiRefillPanel.tsx');
    assert.match(service, /PROVIDERS = \['bkash', 'sslcommerz'\]/);
    assert.match(controller, /\$paymentFree \? AiPaymentFreeRefill::PROVIDERS : \$gateways->aiRefillProviders\(\)/);
    assert.match(controller, /'provider' => \['required', Rule::in\(AiPaymentFreeRefill::PROVIDERS\)\]/);
    assert.match(service, /'payment_status' => 'simulated_paid'/);
    assert.match(service, /\$prefix\.\$pack->price_minor\.':request:'/);
    assert.match(service, /IDEMPOTENCY_KEY_REUSED/);
    assert.match(panel, /<fieldset disabled=\{submitting\}><legend>Choose a payment method/);
    assert.doesNotMatch(panel, /!paymentFree && <fieldset/);
    assert.match(panel, /priceLabel\(pack.price_minor\)/);
    assert.match(panel, /client_request_key: key, provider/);
    assert.match(panel, /result.payment_status !== 'simulated_paid'/);
    assert.match(panel, /if \(paymentFree\) \{[\s\S]*?onRefilled\?\.\(\);\s*return;\s*\}[\s\S]*?window.location.assign/);
});
