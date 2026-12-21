<?php

namespace App\Http\Controllers\PublicSite;

use App\Domain\Identity\Services\ProfileFieldPrivacy;
use App\Http\Controllers\Controller;
use App\Models\User;
use App\Support\Admin\PageVisibility;
use App\Support\Home\GrowthPublicContent;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Response;

final class GrowthSearchController extends Controller
{
    public function __invoke(Request $request): Response
    {
        $input = $request->validate(['q' => 'nullable|string|max:100', 'type' => 'nullable|in:all,challenges,articles,posts,people']);
        $term = trim($input['q'] ?? '');
        $type = $input['type'] ?? 'all';
        $groups = [];
        $rules = PageVisibility::rules();
        $allowed = static fn (string $path): bool => PageVisibility::blocked($rules, $path) === null;
        $filter = '%'.strtr(mb_strtolower($term), ['!' => '!!', '%' => '!%', '_' => '!_']).'%';
        if (mb_strlen($term) >= 2) {
            if (in_array($type, ['all', 'challenges'], true) && $allowed('/daily-challenge')) {
                $groups['challenges'] = GrowthPublicContent::challenges()
                    ->whereRaw("(LOWER(title) LIKE ? ESCAPE '!' OR LOWER(summary) LIKE ? ESCAPE '!')", [$filter, $filter])
                    ->latest('published_at')->latest('id')->limit(12)->get(['slug', 'title', 'topics'])
                    ->filter(fn ($row) => $allowed('/scenarios/'.$row->slug))
                    ->map(fn ($row) => ['href' => '/scenarios/'.$row->slug, 'title' => $row->title, 'subtitle' => ($row->topics ?? [])[0] ?? 'Daily Challenge'])
                    ->values()->all();
            }
            if (config('newsletter.enabled') && in_array($type, ['all', 'articles'], true) && $allowed('/newsroom')) {
                $groups['articles'] = GrowthPublicContent::newsroom()
                    ->whereRaw("(LOWER(title) LIKE ? ESCAPE '!' OR LOWER(summary) LIKE ? ESCAPE '!')", [$filter, $filter])
                    ->latest('published_at')->latest('id')->limit(12)->get(['slug', 'title', 'category'])
                    ->filter(fn ($row) => $allowed('/newsroom/'.$row->slug))
                    ->map(fn ($row) => ['href' => '/newsroom/'.$row->slug, 'title' => $row->title, 'subtitle' => $row->category])
                    ->values()->all();
            }
            if (in_array($type, ['all', 'posts'], true) && $allowed('/community')) {
                $groups['posts'] = GrowthPublicContent::conversations($request->user()?->id)
                    ->whereRaw("(LOWER(posts.title) LIKE ? ESCAPE '!' OR LOWER(posts.body) LIKE ? ESCAPE '!')", [$filter, $filter])
                    ->latest('posts.published_at')->latest('posts.id')->limit(12)->get(['posts.id', 'posts.title', 'posts.topic'])
                    ->filter(fn ($row) => $allowed('/posts/'.$row->id))
                    ->map(fn ($row) => ['href' => '/posts/'.$row->id, 'title' => $row->title ?: 'Community conversation', 'subtitle' => $row->topic])
                    ->values()->all();
            }
            if (in_array($type, ['all', 'people'], true) && $allowed('/members')) {
                $viewer = $request->user();
                $audiences = ProfileFieldPrivacy::profileAudiences($viewer);
                $groups['people'] = User::query()->where('users.status', 'active')->where('users.is_admin', false)
                    ->when(config('pmwaypoint.email_verification_required'), fn ($people) => $people->whereNotNull('users.email_verified_at'))
                    ->whereHas('profile', fn ($profile) => $profile->whereIn('visibility', $audiences))
                    ->where(function ($people) use ($filter, $viewer, $audiences): void {
                        $people->where(function ($name) use ($filter, $viewer, $audiences): void {
                            $name->whereRaw("LOWER(users.name) LIKE ? ESCAPE '!'", [$filter])
                                ->whereHas('profile', function ($profile) use ($viewer, $audiences): void {
                                    $profile->whereIn('visibility', $audiences);
                                    ProfileFieldPrivacy::restrictPublicDirectoryField($profile, 'full_name', $viewer);
                                });
                        })->orWhereHas('profile', function ($profile) use ($filter, $viewer, $audiences): void {
                            $profile->whereIn('visibility', $audiences)->whereRaw("LOWER(role) LIKE ? ESCAPE '!'", [$filter]);
                            ProfileFieldPrivacy::restrictPublicDirectoryField($profile, 'current_job_title', $viewer);
                        });
                    })
                    ->with(['profile:id,user_id,role,visibility,field_visibility'])->orderBy('users.name')->orderBy('users.id')->limit(12)
                    ->get(['users.id', 'users.name'])->filter(fn (User $person) => $allowed('/members/'.$person->id))
                    ->map(fn (User $person) => [
                        'href' => '/members/'.$person->id,
                        'title' => ProfileFieldPrivacy::visible($person->profile, 'full_name', $viewer, $person->id) ? $person->name : 'PMwaypoint member',
                        'subtitle' => ProfileFieldPrivacy::visible($person->profile, 'current_job_title', $viewer, $person->id) ? $person->profile->role : null,
                    ])->values()->all();
            }
        }

        return Inertia::render('public/GrowthSearch', ['query' => $term, 'selectedType' => $type, 'groups' => (object) $groups]);
    }
}
