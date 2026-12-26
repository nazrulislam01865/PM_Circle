<?php

namespace App\Support;

use Illuminate\Http\Request;
use Illuminate\Support\Facades\Storage;

final class PublicShareMetadata
{
    public static function forPage(Request $request, array $page): ?array
    {
        if ($request->user() || !in_array($request->method(), ['GET', 'HEAD'], true)) return null;
        $origin = self::origin();
        if ($origin === null) return null;
        $props = $page['props'] ?? [];
        $component = $page['component'] ?? '';
        $path = ApplicationPath::requestPath($request);
        $image = '/images/branding/pmwaypoint.png';
        $kind = 'website';

        if ($component === 'public/Home' && $path === '/') {
            $title = data_get($props, 'content.hero.title') ?: 'PMwaypoint';
            $accent = data_get($props, 'content.hero.accent');
            if (is_string($accent) && trim($accent)) $title .= ' '.trim($accent);
            $description = data_get($props, 'content.hero.description') ?: '';
            $canonical = '/';
        } elseif ($component === 'newsletter/Show' && ($slug = data_get($props, 'issue.slug')) && $path === 'newsroom/'.$slug) {
            $title = data_get($props, 'issue.title');
            $description = data_get($props, 'issue.meta_description') ?: data_get($props, 'issue.summary');
            $canonical = '/newsroom/'.$slug;
            $candidate = data_get($props, 'issue.share_cover');
            if (is_string($candidate) && $candidate === '/newsroom/'.$slug.'/cover') {
                $image = ApplicationPath::url($candidate);
            } elseif (is_string($candidate)) {
                $local = str_starts_with($candidate, $origin.'/') ? substr($candidate, strlen($origin)) : $candidate;
                if (preg_match('~^/images/[a-zA-Z0-9/_-]+\.(?:png|webp|jpe?g)$~D', $local) && is_file(public_path(ltrim($local, '/')))) {
                    $image = $local;
                }
            }
            $kind = 'article';
        } elseif ($component === 'scenarios/Show' && ($slug = data_get($props, 'scenario.slug')) && $path === 'scenarios/'.$slug) {
            $title = data_get($props, 'scenario.title');
            $description = data_get($props, 'scenario.summary');
            $canonical = '/scenarios/'.$slug;
            $file = data_get($props, 'scenario.cover_image_path');
            $id = data_get($props, 'scenario.id');
            if ($id && is_string($file) && preg_match('~^daily-challenges/([0-9a-f-]{36}\.webp)$~iD', $file, $match)
                && (Storage::disk('public')->exists($file) || Storage::disk('local')->exists($file))) {
                $image = ApplicationPath::url('/scenarios/'.(int) $id.'/cover/'.$match[1]);
            }
            $kind = 'article';
        } elseif ($component === 'learning/CourseShow' && ($slug = data_get($props, 'course.slug')) && $path === 'learning/courses/'.$slug) {
            if (preg_match('/^(?:workspace-demo-|demo-|test-|dummy-)/', $slug)) return null;
            $title = data_get($props, 'course.title');
            $description = data_get($props, 'course.summary');
            $canonical = '/learning/courses/'.$slug;
            $kind = 'article';
            $image = self::publicImage($origin, data_get($props, 'course.coverUrl')) ?? $image;
        } elseif ($component === 'events/Show' && ($slug = data_get($props, 'event.slug')) && $path === 'events/'.$slug) {
            $title = data_get($props, 'event.title');
            $description = data_get($props, 'event.description');
            $canonical = '/events/'.$slug;
            $kind = 'article';
            $image = self::publicImage($origin, data_get($props, 'event.coverUrl')) ?? $image;
        } else {
            // Only existing public page/path pairs. Never infer metadata from a generic
            // title prop (private profiles, search terms, checkout and admin can contain PII).
            $rules = [
                'public/About' => ['about', 'content.banner.title', 'content.banner.description'],
                'public/DiscoverPm' => ['discover-pm', 'pageCopy.banner.pageTitle', 'pageCopy.banner.description'],
                'public/Terms' => ['terms', 'legalPage.content.title', 'legalPage.content.meta_description'],
                'public/Privacy' => ['privacy', 'legalPage.content.title', 'legalPage.content.meta_description'],
                'public/PolicyNotice' => ['refund-policy', 'content.banner.title', 'content.banner.description'],
                'public/Support' => ['help-center', 'content.helpCentre.title', 'content.complaints.description'],
                'public/HowToPurchase' => ['how-to-purchase', 'content.banner.title', 'content.banner.description'],
                'public/Pricing' => ['pricing', 'content.banner.metaTitle', 'content.banner.description'],
                'public/ExploreAi' => ['explore-ai', 'content.banner.metaTitle', 'content.banner.description'],
                'public/AiResumeAssistant' => ['ai-resume-assistant', 'content.banner.metaTitle', 'content.banner.description'],
                'learning/Catalog' => ['learning', null, null, 'Learn & Practice'],
                'scenarios/Index' => ['daily-challenge', 'content.banner.title', 'content.banner.description'],
                'newsletter/Index' => ['newsroom', 'pageCopy.banner.title', 'pageCopy.banner.description'],
                'community/Feed' => ['community', 'content.banner.title', 'content.banner.description'],
                'events/Index' => ['events', 'content.title', 'content.description'],
                'exam/Browse' => ['simulators', 'catalogContent.banner.title', 'catalogContent.banner.metaDescription'],
                'exam/Public' => ['exam-simulator/pmp/details', null, null, 'PMP Exam Simulator'],
            ];
            $rule = $rules[$component] ?? null;
            if (!$rule || $path !== $rule[0] || $request->hasAny(['version', 'view'])) return null;
            $canonical = '/'.$rule[0];
            $title = $rule[1] ? data_get($props, $rule[1]) : ($rule[3] ?? null);
            $description = $rule[2] ? data_get($props, $rule[2]) : '';
        }

        if (!is_string($title) || !trim($title) || !preg_match('~^/[a-z0-9/-]*$~D', $canonical)) return null;
        return ['title' => $title, 'description' => is_string($description) ? $description : '', 'url' => $origin.ApplicationPath::url($canonical),
            'image' => $origin.$image, 'type' => $kind];
    }

    public static function forLaunch(array $copy): ?array
    {
        $origin = self::origin();
        $title = data_get($copy, 'banner.metaTitle');
        $description = data_get($copy, 'banner.description');
        if ($origin === null || !is_string($title) || !trim($title)) return null;
        $image = '/images/branding/pmwaypoint.png';
        if (!is_file(public_path(ltrim($image, '/')))) return null;
        return ['title'=>$title,'description'=>is_string($description) ? $description : '', 'url'=>$origin.'/', 'image'=>$origin.$image, 'type'=>'website'];
    }

    private static function origin(): ?string
    {
        $origin = rtrim((string) config('app.url'), '/');
        $parts = parse_url($origin);
        if (!is_array($parts) || !in_array($parts['scheme'] ?? '', ['http', 'https'], true)
            || empty($parts['host']) || isset($parts['user'])
            || isset($parts['pass']) || isset($parts['fragment']) || isset($parts['query']) || !empty($parts['path'])) return null;
        return $origin;
    }

    /** Prefer only existing site-owned image assets; uploaded/event media requires an expressly public URL. */
    private static function publicImage(string $origin, mixed $candidate): ?string
    {
        if (!is_string($candidate)) return null;
        $path = str_starts_with($candidate, $origin.'/') ? substr($candidate, strlen($origin)) : $candidate;
        if (!preg_match('~^/images/[a-zA-Z0-9/_-]+\.(?:png|webp|jpe?g)$~D', $path)) return null;
        return is_file(public_path(ltrim($path, '/'))) ? $path : null;
    }
}
