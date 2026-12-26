<?php

namespace App\Http\Controllers\Admin;

use App\Domain\Billing\Queries\ModuleAccess;
use App\Domain\Billing\Queries\ModuleAccessHistory;
use App\Domain\AI\Services\AiAllowancePolicy;
use App\Support\Admin\StaffAccess;
use App\Domain\Billing\Queries\MembershipCatalog;
use App\Http\Controllers\Controller;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;

final class ModuleAccessController extends Controller
{
    public function index(Request $request, MembershipCatalog $catalog)
    {
        abort_unless(StaffAccess::allows($request->user(), 'member_access.view'), 403);
        $record = DB::table('membership_module_access')->where('id', 1)->first();
        $allowances = AiAllowancePolicy::current();
        $codes = ModuleAccess::editorCodes();
        $baseline = ModuleAccess::ordered(ModuleAccess::baseline(), $codes);
        $published = $record->published ? json_decode($record->published, true, 512, JSON_THROW_ON_ERROR) : null;
        $draft = $record->draft ? json_decode($record->draft, true, 512, JSON_THROW_ON_ERROR) : null;
        // Central allowance rows, not historical matrix copies, are authoritative.
        $funding = AiAllowancePolicy::amounts($allowances);
        $amounts = array_map(fn ($code) => $funding[$code] ?? 0, $codes);
        $baseline['tokens'] = $amounts;
        if ($published !== null) {
            $published = ModuleAccess::ordered($published, $codes);
            $published['tokens'] = $amounts;
        }
        if ($draft !== null) {
            $draft = ModuleAccess::ordered($draft, $codes);
            $draft['tokens'] = $amounts;
        }
        return Inertia::render('admin/ModuleAccess', [
            'initialFeature' => $request->query('feature') === 'lesson_ai' ? 'lesson_ai' : null,
            'planCodes' => $codes, 'definitions' => ModuleAccess::definitions(), 'baseline' => $baseline,
            'published' => $published, 'draft' => $draft,
            'allowanceRevision' => AiAllowancePolicy::revision($allowances),
            'revision' => (int) $record->revision,
            'history' => fn () => ModuleAccessHistory::recent($amounts, $codes),
            'prices' => fn () => $catalog->durations(includeFree: true),
            'signupPlans' => fn () => $catalog->plans(),
        ]);
    }

    public function update(Request $request)
    {
        abort_unless(StaffAccess::allows($request->user(), 'member_access.view')
            && StaffAccess::allows($request->user(), 'member_access.manage'), 403);
        $data = $request->validate(['plan_codes' => ['sometimes','array','list'], 'allowance_revision' => ['required','string','size:64'], 'revision' => ['required','integer','min:0'], 'action' => ['required','in:draft,publish'], 'matrix' => ['required','array']]);
        $matrix = $data['matrix'];
        $codes = ModuleAccess::editorCodes();
        if (($data['plan_codes'] ?? ModuleAccess::LEGACY_CODES) !== $codes) throw ValidationException::withMessages(['matrix' => 'The list of plans changed. Reload before saving.']);
        $definitions = ModuleAccess::definitions();
        if (count($matrix) !== count($definitions)) throw ValidationException::withMessages(['matrix' => 'The feature matrix is incomplete. Reload the page.']);
        foreach ($definitions as $feature) {
            $values = $matrix[$feature['key']] ?? null;
            if (! is_array($values) || ! array_is_list($values) || count($values) !== count($codes)) $this->invalid($feature);
            foreach ($values as $value) {
                $valid = match ($feature['kind']) {
                    'boolean' => is_bool($value),
                    'number' => is_int($value) && $value >= 0 && $value <= 100000,
                    'options' => is_array($value) && array_is_list($value) && collect($value)->every(fn ($v) => is_int($v) && isset($feature['options'][$v])) && count($value) === count(array_unique($value, SORT_REGULAR)),
                };
                if (! $valid) $this->invalid($feature);
            }
        }
        DB::transaction(function () use ($request, $data, $matrix, $codes): void {
            $record = DB::table('membership_module_access')->where('id', 1)->lockForUpdate()->first();
            if ((int) $record->revision !== (int) $data['revision']) throw ValidationException::withMessages(['matrix' => 'Another administrator changed these settings. Reload before saving.']);
            // Only AI Management may change allowances. Normalize the compatibility field
            // from the current policy, never publish credit amounts supplied by this page.
            DB::table('users')->orderBy('id')->lockForUpdate()->first(['id']);
            $allowances = AiAllowancePolicy::current();
            if (! hash_equals(AiAllowancePolicy::revision($allowances), $data['allowance_revision'])) {
                throw ValidationException::withMessages(['matrix' => 'AI allowances changed. Reload before saving.']);
            }
            $amounts = AiAllowancePolicy::amounts($allowances);
            $matrix['tokens'] = array_map(fn ($code) => $amounts[$code] ?? 0, $codes);
            $columns = array_map(ModuleAccess::column(...), $codes);
            foreach ($matrix as $key => $cells) $matrix[$key] = array_combine($columns, $cells);
            $encoded = json_encode($matrix, JSON_THROW_ON_ERROR);
            $changes = ['draft' => $encoded, 'revision' => $record->revision + 1, 'updated_by' => $request->user()->id, 'updated_at' => now()];
            if ($data['action'] === 'publish') {
                $changes['published'] = $encoded;
                $changes['draft'] = null;
                ModuleAccessHistory::record((int) $changes['revision'], $matrix, (int) $request->user()->id);
            }
            DB::table('membership_module_access')->where('id', 1)->update($changes);
        });
        if ($data['action'] === 'publish') app(ModuleAccess::class)->forget();
        return back()->with('success', $data['action'] === 'publish' ? 'Membership access published.' : 'Draft saved.');
    }

    private function invalid(array $feature): never
    {
        throw ValidationException::withMessages(['matrix' => 'Invalid value for '.$feature['name'].'.']);
    }
}
