<?php

namespace Tests;

use Illuminate\Foundation\Testing\TestCase as BaseTestCase;

abstract class TestCase extends BaseTestCase
{
    protected function setUp(): void
    {
        parent::setUp();

        // Feature tests must not call the local Inertia renderer through the HTTP client.
        // Dedicated SSR tests can explicitly enable rendering after parent::setUp().
        $this->app['config']->set('inertia.ssr.enabled', false);
    }
}
