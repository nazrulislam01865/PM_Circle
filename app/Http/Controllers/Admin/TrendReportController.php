<?php

namespace App\Http\Controllers\Admin;

use App\Domain\Trends\TrendReports;
use App\Http\Controllers\Controller;
use App\Http\Requests\Admin\SaveTrendReportRequest;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;
use Inertia\Response;

final class TrendReportController extends Controller
{
    public function index(Request $request): Response
    {
        $filters = $request->validate([
            'search' => ['sometimes', 'nullable', 'string', 'max:120'],
            'status' => ['sometimes', 'nullable', 'string', 'in:draft,awaiting_review,needs_revision,approved,scheduled,published,withdrawn,rejected,archived'],
        ]);
        $search = trim($filters['search'] ?? '');
        $status = $filters['status'] ?? null;
        $query = DB::table('trend_articles')->where('status', '!=', 'deleted');
        if ($search !== '') {
            $pattern = '%'.str_replace(['!', '%', '_'], ['!!', '!%', '!_'], mb_strtolower($search)).'%';
            $query->where(fn ($q) => $q->whereRaw("lower(title) LIKE ? ESCAPE '!'", [$pattern])->orWhereRaw("lower(category) LIKE ? ESCAPE '!'", [$pattern]));
        }
        if ($status) $query->where('status', $status);

        return Inertia::render('admin/TrendReports', [
            'reports' => $query->orderByDesc('id')->paginate(25, ['id', 'slug', 'title', 'category', 'status', 'listed', 'ai_generated', 'created_at'])->withQueryString(),
            'filters' => ['search' => $search, 'status' => $status],
        ]);
    }

    public function destroy(Request $request, int $report, \App\Domain\AI\Services\AiAdminAccess $access): RedirectResponse
    {
        $access->authorize($request->user(), 'ai.manage_editorial');
        DB::transaction(function () use ($request, $report, $access): void {
            $row = DB::table('trend_articles')->where('id', $report)->lockForUpdate()->first();
            abort_unless($row, 404);
            if ($row->status === 'deleted') return;
            DB::table('trend_articles')->where('id', $report)->update(['status' => 'deleted', 'listed' => false, 'revision' => (int) $row->revision + 1, 'updated_at' => now()]);
            $access->audit($request->user()->id, 'career_trends.report.delete', 'trend_articles', $report, ['status' => $row->status, 'listed' => (bool) $row->listed], ['status' => 'deleted', 'listed' => false], 'Administrator deleted an Insights report');
        }, 3);
        return back()->with('status', 'Insight report deleted.');
    }

    public function subscribers(Request $request): Response
    {
        $search = trim($request->validate(['search' => ['nullable', 'string', 'max:120']])['search'] ?? '');
        $query = DB::table('trend_subscribers as s')->join('users as u', 'u.id', '=', 's.user_id');
        if ($search !== '') {
            $pattern = '%'.str_replace(['!', '%', '_'], ['!!', '!%', '!_'], mb_strtolower($search)).'%';
            $query->where(fn ($q) => $q->whereRaw("lower(u.name) LIKE ? ESCAPE '!'", [$pattern])->orWhereRaw("lower(u.email) LIKE ? ESCAPE '!'", [$pattern]));
        }
        return Inertia::render('admin/InsightSubscribers', [
            'subscribers' => $query->orderByDesc('s.created_at')->orderByDesc('s.user_id')->paginate(25, ['s.user_id', 'u.name', 'u.email', 'u.email_verified_at', 's.created_at'])->withQueryString(),
            'search' => $search,
        ]);
    }

    public function commentReports(): Response
    {
        $reports = DB::table('trend_comment_reports as r')->join('trend_comments as c','c.id','=','r.comment_id')->join('trend_articles as a','a.id','=','c.article_id')->join('users as u','u.id','=','r.user_id')->orderByDesc('r.id')->paginate(25,['r.id','r.reason','r.status','r.created_at','c.body','a.title','a.slug','u.name as reporter']);
        return Inertia::render('admin/InsightCommentReports',['reports'=>$reports]);
    }

    public function reviewCommentReport(Request $request, int $report): RedirectResponse
    {
        $decision = $request->validate(['decision'=>['required','in:approved,rejected']])['decision'];
        DB::transaction(function () use ($request,$report,$decision): void {
            $row = DB::table('trend_comment_reports')->where('id',$report)->lockForUpdate()->first();
            abort_unless($row,404);
            if ($row->status !== 'pending') return;
            if ($decision === 'approved') DB::table('trend_comments')->where(fn ($q)=>$q->where('id',$row->comment_id)->orWhere('parent_id',$row->comment_id))->update(['hidden_at'=>now()]);
            DB::table('trend_comment_reports')->where('id',$report)->update(['status'=>$decision,'reviewed_by'=>$request->user()->id,'reviewed_at'=>now(),'updated_at'=>now()]);
        });
        return back();
    }

    public function edit(?int $report = null): Response
    {
        $row = $report === null ? null : DB::table('trend_articles')->where('id', $report)->first();
        abort_if($report !== null && (! $row || $row->status === 'deleted'), 404);
        $meta = $row ? TrendReports::presentation($row) : [];
        if ($row) $meta['readMinutes'] ??= TrendReports::readingMinutes($row->body_markdown);
        $verified = $row ? TrendReports::sources(collect([$row]))->get($row->id, collect())->values() : [];
        return Inertia::render('admin/TrendReportEditor', ['report' => $row ? [
            'id' => $row->id, 'revision' => $row->revision, 'slug' => $row->slug, 'title' => $row->title, 'summary' => $row->summary, 'category' => $row->category,
            'status' => $row->status, 'listed' => (bool) $row->listed, 'body_markdown' => $row->body_markdown,
            'presentation' => array_intersect_key($meta, array_flip(['articleTitle','articleLead','articleCategoryLabel','readMinutes','thumbnail','hero','attribution','intro','sources'])),
            'sections' => json_decode($row->sections ?? '[]', true) ?: [],
        ] : null, 'verifiedSources' => $verified, 'aiGenerated' => (bool) ($row->ai_generated ?? false), 'sample' => (bool) ($meta['sample'] ?? false)]);
    }

    public function save(SaveTrendReportRequest $request, ?int $report = null): RedirectResponse
    {
        $data = $request->validated();
        try {
            $id = DB::transaction(function () use ($data, $report, $request): int {
                $row = $report === null ? null : DB::table('trend_articles')->where('id', $report)->lockForUpdate()->first();
                abort_if($report !== null && (! $row || $row->status === 'deleted'), 404);
                if ($row && ($row->status === 'published' || $row->listed)) abort_unless(\App\Support\Admin\StaffAccess::allows($request->user(), 'insights.publish'), 403);
                if ((int) ($row->revision ?? 0) !== (int) $data['revision']) throw ValidationException::withMessages(['revision' => 'Report changed. Reload before saving.']);
                if ($row && $row->slug !== $data['slug']) throw ValidationException::withMessages(['slug' => 'Existing report URLs cannot be changed.']);
                $meta = $data['presentation'];
                $meta['readMinutes'] = (int) $meta['readMinutes'];
                $old = $row ? TrendReports::presentation($row) : [];
                // Preserve the provenance flag and verified AI source relationships.
                $meta['sample'] = (bool) ($old['sample'] ?? false);
                // Retain generated editorial metadata when using the existing report editor.
                $meta += array_intersect_key($old, array_flip(['readerDocument','readerPresentation','articleType','geography','tags','eventDate','language','articleSources','imageAlt','articleLength','bodyTarget','readingSpeed','headlineTarget','summaryTarget','sectionKinds','editorialTemplateVersion','keyTakeawayBlock']));
                if ($row && DB::table('trend_article_sources')->where('article_id', $row->id)->exists()) $meta['sources'] = [];
                $markdown = $data['body_markdown'] ?? '';
                if ($row && isset($old['articleLength'])) {
                    $urls = array_column($old['articleSources'] ?? [], 'url');
                    try {
                        $revised = \App\Domain\Careers\Services\CareerTrendArticleTemplate::revise(
                            ['title' => $data['title'], 'summary' => $data['summary'], 'body_markdown' => $markdown, 'source_urls' => $urls],
                            ['body_markdown' => $row->body_markdown, 'source_urls' => $urls, 'article_meta' => $old]
                        );
                    } catch (\App\Domain\AI\Support\AiFailure $failure) {
                        throw ValidationException::withMessages(['body_markdown' => 'Keep the approved article structure, citations, and headline, summary and article word limits.']);
                    }
                    if (! in_array($data['category'], \App\Domain\Careers\Services\CareerTrendArticleTemplate::CATEGORIES, true)) throw ValidationException::withMessages(['category' => 'Choose an approved news category.']);
                    // Structured articles use the validated content, not competing presentation overrides.
                    unset($meta['articleTitle'], $meta['articleLead'], $meta['articleCategoryLabel'], $meta['intro']);
                    $data['sections'] = [];
                    $meta['readMinutes'] = $revised['article_meta']['readMinutes'];
                    // revise() rebuilds the server-owned reader document from edited prose;
                    // never accept one from the client, and drop stale copies when none exists.
                    if (isset($revised['article_meta']['readerDocument'])) $meta['readerDocument'] = $revised['article_meta']['readerDocument'];
                    else unset($meta['readerDocument']);
                    $markdown = $revised['body_markdown'];
                }
                $sections = $data['sections'];
                $hasSectionContent = collect($sections)->contains(fn ($section) => filled($section['text'] ?? null) || filled($section['image'] ?? null) || filled($section['chart'] ?? null) || ! empty($section['bullets']));
                if ($data['status'] === 'published' && trim($markdown) === '' && ! $hasSectionContent && empty($meta['intro'])) throw ValidationException::withMessages(['body_markdown' => 'Add report content before publishing.']);
                $values = [
                    'slug' => $data['slug'], 'title' => $data['title'], 'summary' => $data['summary'], 'category' => $data['category'],
                    'status' => $data['status'], 'listed' => (bool) $data['listed'], 'body_markdown' => $markdown,
                    'presentation' => json_encode($meta, JSON_THROW_ON_ERROR), 'sections' => json_encode($sections, JSON_THROW_ON_ERROR),
                    'revision' => (int) ($row->revision ?? 0) + 1, 'ai_generated' => (bool) ($row->ai_generated ?? false),
                    'approved_by' => $data['status'] === 'published' ? $request->user()->id : ($row->approved_by ?? null),
                    'published_at' => $row->published_at ?? ($data['status'] === 'published' ? now() : null), 'updated_at' => now(),
                ];
                if ($row) { DB::table('trend_articles')->where('id', $row->id)->update($values); $id = $row->id; }
                else $id = DB::table('trend_articles')->insertGetId($values + ['created_at' => now()]);
                $version = (int) DB::table('trend_article_versions')->where('article_id', $id)->max('version') + 1;
                DB::table('trend_article_versions')->insert(['article_id' => $id, 'version' => $version, 'editor_id' => $request->user()->id, 'body_markdown' => $markdown, 'change_summary' => 'Report content saved via admin', 'created_at' => now(), 'updated_at' => now()]);
                return $id;
            }, 3);
        } catch (UniqueConstraintViolationException $exception) {
            if ($report !== null) throw $exception;
            throw ValidationException::withMessages(['slug' => 'This report URL already exists.']);
        }
        return to_route('admin.trend-reports.edit', ['report' => $id])->with('status', 'Trend report saved.');
    }
}
