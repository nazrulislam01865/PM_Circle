<?php

namespace App\Support;

use App\Support\Admin\SiteBranding;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

final class ErrorPages
{
    public static function data(int $status): array
    {
        $request = app()->bound('request') ? request() : null;
        $memoKey = 'pm.error.page.'.$status;
        if ($request && $request->attributes->has($memoKey)) {
            return $request->attributes->get($memoKey);
        }
        // The optional on-disk snapshot is safe even when Redis or PostgreSQL is unavailable.
        $branding = null;
        $snapshot = storage_path('app/public/error-branding.json');
        if (is_readable($snapshot)) {
            $branding = json_decode((string) @file_get_contents($snapshot), true);
            if (! is_array($branding) || ($branding['name'] ?? null) !== SiteBranding::NAME
                || ! is_bool($branding['custom_logo'] ?? null) || ! is_string($branding['logo_url'] ?? null)
                || ! preg_match('~^/(?:images/branding/pmwaypoint\.png|storage/branding/[a-zA-Z0-9_-]+\.(?:png|jpg|jpeg|webp))$~D', $branding['logo_url'])) {
                $branding = null;
            }
        }
        $back = '/';
        if ($request && ($referer = $request->headers->get('referer'))) {
            $parts = parse_url($referer);
            if (is_array($parts) && ($parts['host'] ?? '') === $request->getHost()
                && ($parts['scheme'] ?? '') === $request->getScheme()
                && ($parts['port'] ?? ($request->isSecure() ? 443 : 80)) === $request->getPort()) {
                $back = ($parts['path'] ?? '/').(isset($parts['query']) ? '?'.$parts['query'] : '');
            }
        }
        $retry = $request && $request->isMethodSafe() ? $request->getRequestUri() : $back;
        $build = require resource_path('views/errors/data.php');

        $page = $build($status, $branding, $retry, $back);
        if (config('launch.enabled')) {
            $mounted = $request && ApplicationPath::isMounted($request->getPathInfo());
            $page['homeUrl'] = $mounted ? ApplicationPath::url('/') : '/';
            foreach ($page['actions'] as &$action) {
                if (in_array($action['key'], ['home', 'courses', 'signin'], true)) {
                    $action['href'] = $mounted ? ApplicationPath::url($action['href']) : '/';
                } elseif (! $mounted && ApplicationPath::isMounted($action['href'])) {
                    $action['href'] = '/';
                }
            }
            unset($action);
        }
        $request?->attributes->set($memoKey, $page);

        return $page;
    }

    /** Refresh only on an explicit branding update / deployment, never on an error request. */
    public static function syncBranding(): void
    {
        $brand = SiteBranding::load();
        $snapshot = storage_path('app/public/error-branding.json');
        $tmp = tempnam(dirname($snapshot), 'error-brand-');
        if ($tmp === false) {
            throw new \RuntimeException('Unable to create error branding snapshot.');
        }
        try {
            $data = array_intersect_key($brand, array_flip(['name', 'logo_url', 'custom_logo']));
            if (file_put_contents($tmp, json_encode($data, JSON_THROW_ON_ERROR)) === false || ! chmod($tmp, 0644) || ! rename($tmp, $snapshot)) {
                throw new \RuntimeException('Unable to update error branding snapshot.');
            }
        } finally {
            if (is_file($tmp)) {
                @unlink($tmp);
            }
        }
    }

    /** Preserve status and exception headers; Inertia receives a minimal page with no shared DB props. */
    public static function inertia(Response $response, Request $request): Response
    {
        $status = $response->getStatusCode();
        if (! in_array($status, [403, 404, 405, 419, 429, 500, 502, 503, 504], true)
            || ! str_contains((string) $response->getContent(), 'data-pm-error-page="'.$status.'"')) {
            return $response;
        }
        $response->headers->set('Cache-Control', 'no-store, private');
        $response->headers->set('X-Robots-Tag', 'noindex, nofollow');
        if (! $request->hasHeader('X-Inertia') || $request->expectsJson() || \App\Support\ApplicationPath::matches($request, 'api/*')) {
            return $response;
        }
        $page = self::data($status);
        $response->setContent(json_encode([
            'component' => 'errors/Status', 'props' => ['errorPage' => $page],
            'url' => $request->getRequestUri(), 'version' => $request->header('X-Inertia-Version', ''),
            'clearHistory' => false, 'encryptHistory' => (bool) config('inertia.history.encrypt', false),
        ], JSON_THROW_ON_ERROR | JSON_INVALID_UTF8_SUBSTITUTE));
        $response->headers->set('Content-Type', 'application/json');
        $response->headers->set('X-Inertia', 'true');
        $response->headers->remove('Content-Length');
        $response->setVary('X-Inertia', false);

        return $response;
    }
}
