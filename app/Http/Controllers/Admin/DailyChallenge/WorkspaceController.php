<?php

namespace App\Http\Controllers\Admin\DailyChallenge;

use App\Domain\AI\Services\AiAdminAccess;
use App\Domain\AI\Services\AiEditorialService;
use App\Domain\AI\Services\AiFeatureRouting;
use App\Domain\AI\Services\AiGateway;
use App\Domain\AI\Services\FeatureConnectionStatus;
use App\Domain\AI\Support\AiFailure;
use App\Domain\DailyChallenge\Services\DailyChallengeGenerationBrief;
use App\Domain\DailyChallenge\Services\DailyChallengeSettings;
use App\Domain\DailyChallenge\Services\WorkspaceRules;
use App\Http\Controllers\Controller;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;

final class WorkspaceController extends Controller
{
    private function drafts()
    {
        return DB::table('ai_editorial_drafts')->where('feature', 'scenario_generate');
    }

    private function content(object $row): ?array
    {
        if (! $row->payload_encrypted) return null;
        try {
            return json_decode(Crypt::decryptString($row->payload_encrypted), true, 512, JSON_THROW_ON_ERROR);
        } catch (\Throwable) {
            return null;
        }
    }

    public function index(Request $request, AiAdminAccess $access, DailyChallengeSettings $policy)
    {
        $access->authorize($request->user(), 'ai.manage_editorial');
        $section = $request->query('section', 'challenges');
        if (in_array($section, ['analytics', 'moderation'], true)) {
            return redirect()->route('admin.ai.daily-challenge.workspace', ['section' => 'challenges']);
        }
        abort_unless(in_array($section, ['challenges', 'setup'], true), 404);
        $tab = $request->query('tab', 'schedule');
        abort_unless(in_array($tab, ['schedule', 'content', 'ai', 'history'], true), 404);
        $settings = $policy->get();
        $props = ['section' => $section, 'tab' => $tab, 'today' => now('Asia/Dhaka')->toDateString(),
            'settings' => ['enabled' => (bool) $settings->enabled, 'auto_publish' => (bool) $settings->auto_publish,
                'auto_review' => (bool) $settings->auto_review, 'publish_time' => $settings->publish_time,
                'generate_time' => $settings->generate_time ?? Carbon::createFromFormat('H:i', $settings->publish_time)->subHour()->format('H:i'),
                'frequency' => $settings->frequency ?? 'daily', 'expiry_hours' => (int) $settings->expiry_hours,
                'max_reviews_per_user_daily' => (int) $settings->max_reviews_per_user_daily],
            'notice' => session('daily_generation_notice') ?? session('status'), 'rules' => WorkspaceRules::get($settings),
            'coverModel' => config('pm-ai.daily_cover_model'), 'retryableErrors' => AiEditorialService::SCENARIO_RETRYABLE_ERRORS];
        if ($section === 'setup' && $tab === 'ai') $props['coverConnection'] = app(\App\Domain\AI\Services\EditorialImageConnection::class)->status();
        if ($section === 'challenges') {
            $status = $request->query('status', 'all');
            abort_unless(in_array($status, ['all','draft','pending_approval','approved','published','closed','failed','queued','backup','test'], true), 404);
            // Independently paginated lists; published drafts are represented by the scenario, not duplicated.
            $drafts = $this->drafts()->leftJoin('ai_requests as r','r.id','=','ai_editorial_drafts.request_id')->where('ai_editorial_drafts.status', '!=', 'published');
            $published = DB::table('scenarios')->whereNotNull('daily_slot');
            if ($status === 'pending_approval') $drafts->whereNotNull('ai_editorial_drafts.payload_encrypted')->whereIn('ai_editorial_drafts.status', $settings->auto_publish ? ['pending_review'] : ['pending_review','scheduled']);
            elseif ($status === 'draft') $drafts->whereIn('ai_editorial_drafts.status', ['pending_review','scheduled']);
            elseif ($status === 'backup') $drafts->where('slot_key', 'like', 'daily-backup:%');
            elseif ($status === 'test') $drafts->where('slot_key', 'like', 'daily-test:%');
            elseif ($status !== 'all') $drafts->where('ai_editorial_drafts.status', $status);
            $props['drafts'] = in_array($status, ['published','closed'], true) ? null : $drafts->orderByDesc('ai_editorial_drafts.id')->paginate(10, ['ai_editorial_drafts.id','slot_key','ai_editorial_drafts.status','ai_editorial_drafts.payload_encrypted','publication_at','ai_editorial_drafts.created_at','generation_attempts','request_id','cover_status','cover_error_code','r.error_code','r.status as request_status'], 'draft_page')->withQueryString()->through(function ($row) {
                $content = $this->content($row);
                return ['id'=>$row->id,'title'=>$content['title'] ?? 'Generation request','topic'=>$content['focus'] ?? ($content['topics'][0] ?? '—'),
                    'difficulty'=>$content['difficulty'] ?? '—','status'=>$row->status,'slot_key'=>$row->slot_key,'publication_at'=>$row->publication_at,
                    'created_at'=>$row->created_at,'has_payload'=>(bool) $content,'generation_attempts'=>$row->generation_attempts,'error_code'=>$row->error_code,'request_status'=>$row->request_status,'cover_status'=>$row->cover_status,'cover_error_code'=>$row->cover_error_code];
            });
            $props['published'] = in_array($status, ['all','published','closed'], true) ? $published->when($status !== 'all', fn ($q) => $q->where('status',$status))->orderByDesc('daily_slot')->orderByDesc('id')->paginate(10, ['id','title','focus','difficulty','status','daily_slot','expires_at','slug'], 'published_page')->withQueryString() : null;
            $props['status'] = $status;
        }
        if ($section === 'setup' && $tab === 'content') {
            $props['rules']['topics'] = implode("\n", WorkspaceRules::topics($settings, $props['rules']));
        }
        if ($section === 'setup' && $tab === 'ai') {
            $feature = DB::table('ai_features')->where('code','scenario_generate')->first();
            $props['connection'] = app(FeatureConnectionStatus::class)->status('daily-challenge', $feature?->model, (bool) $feature?->enabled);
            // Resolve safe display metadata from the same primary assignment used by the AI worker.
            // Never send an environment value, encrypted secret or API key to the browser.
            $account = app(AiFeatureRouting::class)->primaryAccounting('scenario_generate', 'daily_challenge_api_key');
            $ref = $account['ref'] ?? null;
            if (is_string($ref) && preg_match('/^credential:([0-9]+)$/D', $ref, $match)) {
                $props['connection']['provider_name'] = DB::table('ai_workspace_credentials as c')
                    ->join('ai_workspace_providers as p', 'p.id', '=', 'c.provider_id')
                    ->where('c.id', (int) $match[1])->value('p.name');
            } elseif ($ref === 'credential:env:daily_challenge_api_key') {
                $props['connection']['provider_name'] = DB::table('ai_workspace_providers')
                    ->where('adapter', $props['connection']['provider'])->where('is_default', true)->value('name');
            }
            $props['timeout'] = (int) $props['rules']['timeout'];
        }
        if ($section === 'setup' && $tab === 'history') {
            $props['runs'] = DB::table('ai_requests as r')->leftJoin('ai_editorial_drafts as d', function ($join) {
                $join->on('d.id','=','r.subject_id')->where('r.subject_type','editorial_draft');
            })->whereIn('r.feature_code',['scenario_generate','daily_challenge_review'])->whereIn('r.subject_type',['editorial_draft','feature_connection_test'])
                ->orderByDesc('r.id')->simplePaginate(10, ['r.id','r.subject_type','r.feature_code','d.slot_key','r.status','r.updated_at','r.error_code','d.status as request_status'], 'runs_page')->withQueryString();
            $props['publications'] = DB::table('scenarios')->whereNotNull('daily_slot')->orderByDesc('published_at')->orderByDesc('id')->simplePaginate(10, ['id','title','daily_slot','status','published_at'], 'publications_page')->withQueryString();
            $props['audit'] = DB::table('ai_audit_events as a')->leftJoin('users as u','u.id','=','a.actor_id')->where(fn ($q) => $q->where('a.action','like','daily_challenge.%')->orWhere('a.subject_type','daily_challenge_settings')->orWhere(fn ($q) => $q->where('a.subject_type','scenarios')->whereIn('a.subject_id',DB::table('scenarios')->whereNotNull('daily_slot')->select('id')))->orWhere(fn ($q) => $q->where('a.subject_type','ai_editorial_drafts')->whereIn('a.subject_id',$this->drafts()->select('id'))))->orderByDesc('a.id')->simplePaginate(10, ['a.id','a.action','a.reason','a.created_at','u.name'], 'audit_page')->withQueryString();
        }
        return Inertia::render('admin/DailyChallenge', $props);
    }

    public function settings(Request $request, AiAdminAccess $access, DailyChallengeSettings $policy)
    {
        $access->authorize($request->user(), 'ai.manage_editorial');
        $tab = $request->validate(['tab'=>['required',Rule::in(['schedule','content','template','ai'])]])['tab'];
        $rules = match ($tab) {
            'schedule' => ['enabled'=>'required|boolean','auto_publish'=>'required|boolean','frequency'=>'required|in:daily,weekdays','generate_time'=>'required|date_format:H:i','publish_time'=>'required|date_format:H:i|after:generate_time','expiry_hours'=>'required|integer|between:1,168'],
            'content' => ['keywords'=>'sometimes|nullable|string|max:6000','topics'=>'required_without:keywords|nullable|string|max:6000','cooldown'=>'required|integer|between:0,30','similarity'=>'required|integer|between:50,100','beginner'=>'required|integer|between:0,100','intermediate'=>'required|integer|between:0,100','advanced'=>'required|integer|between:0,100','tone'=>'required|string|max:6000','guidance'=>'required|string|max:6000'],
            'template' => array_fill_keys(['tags','title','situation','question','takeaway','facts','tag_instruction','criteria'], 'required|string|max:6000'),
            'ai' => ['cover_enabled'=>'sometimes|boolean','cover_prompt'=>'sometimes|nullable|string|max:1000','timeout'=>'required|integer|between:8,45','retries'=>'required|integer|between:0,5','fallback'=>'required|in:hold,backup','notify'=>'required|in:Editorial team,Disabled','auto_review'=>'required|boolean','max_reviews_per_user_daily'=>'required|integer|between:1,50'],
        };
        $data = $request->validate($rules);
        if (array_key_exists('cover_prompt', $data)) $data['cover_prompt'] = trim((string) $data['cover_prompt']);
        if (array_key_exists('cover_enabled', $data)) $data['cover_enabled'] = (bool) $data['cover_enabled'];
        if ($tab === 'content') {
            $topics = WorkspaceRules::list((string) ($data['topics'] ?? ''), '/\R/');
            if (array_key_exists('keywords', $data)) {
                $keywords = WorkspaceRules::list((string) $data['keywords'], '/[,\r\n]+/');
                if (collect($keywords)->contains(fn ($keyword) => mb_strlen($keyword) > 80)) {
                    throw ValidationException::withMessages(['keywords' => 'Each keyword must be at most 80 characters.']);
                }
                $data['keywords'] = implode(', ', $keywords);
            }
            if ((! $topics && empty($data['keywords'])) || collect($topics)->contains(fn ($topic) => mb_strlen($topic) > 80)) {
                throw ValidationException::withMessages(['topics' => 'Enter keywords or at least one topic, with at most 80 characters per topic.']);
            }
            $data['topics'] = implode("\n", $topics);
            if ((int) $data['beginner'] + (int) $data['intermediate'] + (int) $data['advanced'] !== 100) {
                throw ValidationException::withMessages(['advanced' => 'Difficulty percentages must total 100.']);
            }
        }
        if ($tab === 'template') {
            $tags = WorkspaceRules::list($data['tags'], '/,/');
            if (! $tags || count($tags) > 40 || collect($tags)->contains(fn ($tag) => mb_strlen($tag) > 80)) {
                throw ValidationException::withMessages(['tags' => 'Enter 1–40 comma-separated tags, each at most 80 characters.']);
            }
            $data['tags'] = implode(', ', $tags);
        }
        if ($tab === 'schedule' && $data['enabled'] && ! $policy->isReady()) throw ValidationException::withMessages(['enabled'=>'Configure the Daily Challenge AI connection before enabling automation.']);
        DB::transaction(function () use ($tab,$data,$access,$request) {
            $before = DB::table('daily_challenge_settings')->where('id',1)->lockForUpdate()->firstOrFail();
            $values = $tab === 'schedule' ? $data : [];
            if ($tab !== 'schedule') {
                $config = WorkspaceRules::get($before);
                $values['workspace_rules'] = json_encode(array_replace($config, array_diff_key($data,array_flip(['auto_review','max_reviews_per_user_daily']))),JSON_THROW_ON_ERROR);
                if ($tab === 'ai') $values += array_intersect_key($data,array_flip(['auto_review','max_reviews_per_user_daily']));
            }
            DB::table('daily_challenge_settings')->where('id',1)->update($values + ['updated_at'=>now()]);
            if ($tab === 'schedule' && $before->publish_time !== $data['publish_time']) {
                $rows = $this->drafts()->whereIn('status',['queued','scheduled','pending_review','approved'])->where('slot_key','like','daily-scenario:%')->get(['id','slot_key']);
                foreach ($rows as $row) {
                    $date = substr($row->slot_key,15);
                    if (preg_match('/^\d{4}-\d{2}-\d{2}$/',$date)) DB::table('ai_editorial_drafts')->where('id',$row->id)->update(['publication_at'=>Carbon::parse($date.' '.$data['publish_time'],'Asia/Dhaka')->utc(),'updated_at'=>now()]);
                }
            }
            $access->audit($request->user()->id,'daily_challenge.settings.'.$tab,'daily_challenge_settings',1,(array) $before,$values,'Administrator saved '.$tab.' settings');
        },3);
        return back()->with('status','Settings saved.');
    }

    public function create(Request $request, AiAdminAccess $access, AiGateway $gateway, DailyChallengeSettings $policy)
    {
        $access->authorize($request->user(),'ai.manage_editorial');
        $data = $request->validate(['mode'=>'required|in:manual,test','key'=>'required|uuid','count'=>'sometimes|integer|between:1,5']);
        $mode = $data['mode'];
        $count = $mode === 'test' ? (int) ($data['count'] ?? 1) : 1;
        $prefix = ($mode === 'test' ? 'daily-test:' : 'daily-backup:').$data['key'];
        try {
            DB::transaction(function () use ($mode,$prefix,$count,$gateway,$policy,$access,$request) {
                // Serialize admission with settings saves and scheduled generation. Replay the same batch safely.
                DB::table('daily_challenge_settings')->where('id',1)->lockForUpdate()->firstOrFail();
                $firstSlot = $mode === 'test' ? $prefix.':1' : $prefix;
                if ($this->drafts()->where('slot_key',$firstSlot)->exists()) return;
                if ($mode === 'test' && ! $policy->isReady()) throw new AiFailure('FEATURE_DISABLED',503);
                if ($mode === 'test' && ! (app()->environment('local') && config('pm-ai.daily_challenge_skip_generation_moderation',false)) && ! filled(app(\App\Domain\AI\Services\AiFeatureRouting::class)->dailyChallengeModerationSecret())) throw new AiFailure('MODERATION_NOT_CONFIGURED',503);
                $date = now('Asia/Dhaka')->toDateString();
                $briefs = $mode === 'test' ? app(DailyChallengeGenerationBrief::class)->forTests($date, $count) : [];
                $history = $mode === 'test' ? app(\App\Domain\AI\Services\EditorialHistory::class)->scenarios(includeTests: true) : [];
                for ($index = 0; $index < $count; $index++) {
                    $slot = $mode === 'test' ? $prefix.':'.($index + 1) : $prefix;
                    $id = DB::table('ai_editorial_drafts')->insertGetId(['feature'=>'scenario_generate','slot_key'=>$slot,'status'=>$mode === 'test' ? 'queued' : 'pending_review','created_by_ai'=>$mode === 'test','created_at'=>now(),'updated_at'=>now()]);
                    if ($mode === 'test') {
                        $gateway->submitEditorial('scenario_generate', $id, [
                            'local_publication_date' => $date,
                            ...$history,
                            'editorial_brief' => $briefs[$index],
                            'test_sample' => ['number' => $index + 1, 'total' => $count],
                        ]);
                        $this->drafts()->where('id', $id)->update(['generation_attempts' => 1]);
                    }
                    $access->audit($request->user()->id,'daily_challenge.draft.'.$mode,'ai_editorial_drafts',$id,null,['slot'=>$slot],'Administrator created draft');
                }
            },3);
        } catch (AiFailure $e) {
            throw ValidationException::withMessages(['action' => match ($e->safeCode) {
                'TOPIC_POOL_EMPTY' => 'Add at least one enabled topic before testing generation.',
                'FEATURE_DISABLED', 'EDITORIAL_NOT_CONFIGURED', 'PROVIDER_NOT_CONFIGURED' => 'Enable and configure Daily Challenge generation in AI Workspace.',
                'MODERATION_NOT_CONFIGURED' => 'Configure the Daily Challenge AI safety connection in AI Workspace.',
                'DAILY_AI_BUDGET_REACHED', 'MONTHLY_AI_BUDGET_REACHED', 'FEATURE_AI_BUDGET_REACHED', 'BUDGET_NOT_CONFIGURED' => 'The AI budget cannot cover this batch. Reduce the number of test challenges or review the AI budget.',
                default => 'Generation could not be queued: '.$e->safeCode,
            }]);
        }
        return redirect('/admin/ai/daily-challenge/workspace?section=challenges'.($mode === 'test' ? '&status=test' : ''))->with('status',$mode === 'test' ? 'Test generation queued. Refresh to see the drafts. Test drafts cannot be published.' : 'Draft created. Open Edit to add content.');
    }

    public function show(Request $request, int $draft, AiAdminAccess $access)
    {
        $access->authorize($request->user(),'ai.manage_editorial');
        $row = $this->drafts()->where('id',$draft)->firstOrFail();
        return response()->json(['content'=>$this->content($row),'status'=>$row->status]);
    }

    public function edit(Request $request, int $draft, AiAdminAccess $access, AiEditorialService $editorial)
    {
        $access->authorize($request->user(),'ai.manage_editorial');
        $row = $this->drafts()->where('id',$draft)->firstOrFail();
        $data = $request->validate([
            'approve'=>'sometimes|boolean',
            'content'=>'required|array:title,summary,situation,learner_prompt,known_facts,topics,difficulty,focus,rubric_criteria',
            'content.title'=>'required|string|max:180','content.summary'=>'required|string|max:1500',
            'content.situation'=>'required|string|max:6000','content.learner_prompt'=>'required|string|max:1500',
            'content.difficulty'=>'required|string|max:32','content.focus'=>'required|string|max:80',
            'content.known_facts'=>'required|array|min:2|max:8','content.known_facts.*'=>'required|string|max:1000',
            'content.topics'=>'required|array|min:1|max:5','content.topics.*'=>'required|string|max:80',
            'content.rubric_criteria'=>'required|array|min:2|max:5','content.rubric_criteria.*'=>'required|array:key,description,max_points',
            'content.rubric_criteria.*.key'=>'required|string|distinct|max:60|regex:/^[a-z][a-z0-9_]*$/',
            'content.rubric_criteria.*.description'=>'required|string|max:500','content.rubric_criteria.*.max_points'=>'required|integer|between:1,10',
        ]);
        foreach ($data['content']['rubric_criteria'] as &$criterion) $criterion['max_points'] = (int) $criterion['max_points'];
        unset($criterion);
        if (array_sum(array_column($data['content']['rubric_criteria'], 'max_points')) !== 10) {
            throw ValidationException::withMessages(['content.rubric_criteria' => 'Assessment criteria must total exactly 10 points.']);
        }
        try {
            DB::transaction(function () use ($request, $draft, $data, $editorial) {
                $editorial->edit($request->user(), $draft, $data['content'], 'Daily Challenge draft edited');
                if ($data['approve'] ?? false) {
                    $editorial->approve($request->user(), $draft, 'Daily Challenge editor approval', allowPrivateTestReview: true);
                }
            }, 3);
        }
        catch (AiFailure $e) { throw ValidationException::withMessages(['action'=>$e->safeCode]); }
        return back()->with('status', ($data['approve'] ?? false)
            ? (str_starts_with($row->slot_key, 'daily-test:')
                ? 'Test draft approved privately. It cannot be scheduled or published.'
                : (str_starts_with($row->slot_key, 'daily-backup:') ? 'Draft saved and approved. Assign a publication date or keep it in the backup pool.' : 'Draft saved and approved. Scheduled publication follows your saved release settings.'))
            : 'Draft saved.');
    }

    public function approve(Request $request, int $draft, AiAdminAccess $access, AiEditorialService $editorial)
    {
        $access->authorize($request->user(),'ai.manage_editorial');
        $row = $this->drafts()->where('id',$draft)->firstOrFail();
        try { $editorial->approve($request->user(),$draft,'Daily Challenge editor approval', allowPrivateTestReview: true); }
        catch (AiFailure $e) { throw ValidationException::withMessages(['action'=>$e->safeCode]); }
        return back()->with('status', str_starts_with($row->slot_key, 'daily-test:') ? 'Test draft approved privately. It cannot be scheduled or published.' : 'Draft approved.');
    }

    public function assign(Request $request, int $draft, AiAdminAccess $access, DailyChallengeSettings $policy)
    {
        $access->authorize($request->user(),'ai.manage_editorial');
        $date = $request->validate(['date'=>'required|date_format:Y-m-d|after_or_equal:'.now('Asia/Dhaka')->toDateString()])['date'];
        $settings = $policy->get();
        if (! WorkspaceRules::eligibleDay($settings,$date)) throw ValidationException::withMessages(['date'=>'Choose an eligible publishing day.']);
        DB::transaction(function () use ($draft,$date,$settings,$request,$access) {
            DB::table('daily_challenge_settings')->where('id',1)->lockForUpdate()->firstOrFail();
            $row = $this->drafts()->where('id',$draft)->lockForUpdate()->firstOrFail();
            $slot = 'daily-scenario:'.$date;
            if ($row->status !== 'approved' || ! str_starts_with($row->slot_key,'daily-backup:') || ! $row->payload_encrypted) throw ValidationException::withMessages(['date'=>'Approve an unused backup first.']);
            if ($this->drafts()->where('slot_key',$slot)->exists() || DB::table('scenarios')->where('daily_slot',$date)->exists()) throw ValidationException::withMessages(['date'=>'This date already has a challenge or generation request.']);
            $publish = Carbon::parse($date.' '.$settings->publish_time,'Asia/Dhaka')->utc();
            if ($publish->copy()->addHours((int) $settings->expiry_hours)->isPast()) throw ValidationException::withMessages(['date'=>'This publication window has closed.']);
            $this->drafts()->where('id',$draft)->update(['slot_key'=>$slot,'publication_at'=>$publish,'updated_at'=>now()]);
            $access->audit($request->user()->id,'daily_challenge.draft.assign','ai_editorial_drafts',$draft,null,['slot'=>$slot],'Administrator assigned approved draft');
        },3);
        return back()->with('status','Approved draft scheduled.');
    }
}
