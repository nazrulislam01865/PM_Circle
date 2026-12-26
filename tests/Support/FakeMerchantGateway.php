<?php

namespace Tests\Support;

use App\Domain\Billing\Payments\Contracts\PaymentGateway;
use App\Domain\Billing\Payments\DTO\CheckoutSession;
use App\Domain\Billing\Payments\DTO\VerifiedPayment;

final class FakeMerchantGateway implements PaymentGateway
{
    public ?VerifiedPayment $receipt = null;
    public int $starts = 0;

    public function __construct(private readonly string $merchant = 'bkash') {}

    public function provider(): string { return $this->merchant; }

    public function start(object $order): CheckoutSession
    {
        $this->starts++;
        return new CheckoutSession('https://merchant-test.example/checkout/'.$order->uuid, 'session-'.$order->uuid);
    }

    public function verify(string $payload, array $headers): VerifiedPayment
    {
        if ($this->receipt === null) {
            throw new \App\Domain\Billing\Payments\PaymentFailure('UNVERIFIED_PAYMENT', 403);
        }
        return $this->receipt;
    }
}
