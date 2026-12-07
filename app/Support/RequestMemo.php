<?php

namespace App\Support;

/** Memoize only inside the current HTTP request, never across queue jobs or workers. */
final class RequestMemo
{
    public static function remember(string $key, callable $resolve): mixed
    {
        if (! app()->bound('request') || request()->route() === null) {
            return $resolve();
        }

        $attributes = request()->attributes;
        if (! $attributes->has($key)) {
            $attributes->set($key, $resolve());
        }

        return $attributes->get($key);
    }

    public static function forget(string $key): void
    {
        if (app()->bound('request')) {
            request()->attributes->remove($key);
        }
    }
}
