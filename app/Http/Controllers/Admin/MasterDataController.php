<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Http\Requests\Admin\StoreMasterDataOptionRequest;
use App\Http\Requests\Admin\UpdateMasterDataOptionRequest;
use App\Models\MasterDataOption;
use App\Support\Admin\HomepageMasterData;
use App\Support\Admin\InterviewMasterData;
use App\Support\Admin\QuestionTypeMasterData;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Response;

final class MasterDataController extends Controller
{
    public function index(): Response
    {
        return $this->catalog(false);
    }

    public function navigationIndex(): Response|RedirectResponse
    {
        if (request()->query('category') === 'footer_menu') {
            return to_route('admin.footer.edit');
        }

        return $this->catalog(true);
    }

    private function catalog(bool $navigation): Response
    {
        $groups = $navigation ? HomepageMasterData::NAVIGATION_GROUPS : HomepageMasterData::editableDropdownGroups();
        $selected = request()->query('category');
        if (! $navigation && $selected === 'pmp_question_type') $selected = QuestionTypeMasterData::CATEGORY;
        if (! is_string($selected) || ! array_key_exists($selected, $groups)) {
            $selected = array_key_first($groups);
        }

        return Inertia::render('admin/MasterData', [
            'categories' => HomepageMasterData::categories($navigation),
            'selectedCategory' => $selected,
            'navigation' => $navigation,
            'supportedQuestionTypes' => ! $navigation && $selected === QuestionTypeMasterData::CATEGORY ? collect(QuestionTypeMasterData::definitions())->map(fn (string $label, string $value) => ['value' => $value, 'label' => $label])->values()->all() : [],
            'options' => HomepageMasterData::options(includeInactive: true, categories: array_keys($groups)),
        ]);
    }

    public function store(StoreMasterDataOptionRequest $request): RedirectResponse
    {
        $values = $request->validated();
        MasterDataOption::query()->create([
            ...$values,
            'sort_order' => min(65535, (int) MasterDataOption::query()->where('category', $values['category'])->max('sort_order') + 10),
            'is_active' => true,
        ]);

        if ($request->routeIs('admin.navigation.store')) {
            \App\Support\Admin\SiteNavigation::clearCache();
        }

        return to_route($request->routeIs('admin.navigation.store') ? 'admin.navigation.index' : 'admin.master-data.index', ['category' => $values['category']])->with('status', 'Value added.');
    }

    public function update(UpdateMasterDataOptionRequest $request, MasterDataOption $masterDataOption): RedirectResponse
    {
        $groups = $request->routeIs('admin.navigation.update') ? HomepageMasterData::NAVIGATION_GROUPS : HomepageMasterData::editableDropdownGroups();
        abort_unless(array_key_exists($masterDataOption->category, $groups), 403);
        $groups = $request->routeIs('admin.navigation.update') ? HomepageMasterData::NAVIGATION_GROUPS : HomepageMasterData::editableDropdownGroups();
        abort_unless(array_key_exists($masterDataOption->category, $groups), 404);
        $values = $request->validated();
        if (isset(InterviewMasterData::GROUPS[$masterDataOption->category]) && ! $values['is_active']) {
            DB::transaction(function () use ($masterDataOption, $values): void {
                $records = DB::table('master_data_options')->where('category', $masterDataOption->category)
                    ->orderBy('id')->lockForUpdate()->get(['id', 'is_active']);
                if (! $records->contains(fn ($row) => $row->id !== $masterDataOption->id && $row->is_active)) {
                    throw ValidationException::withMessages(['is_active' => 'Keep at least one active interview option in this group.']);
                }
                $masterDataOption->update($values);
            });
        } else {
            $masterDataOption->update($values);
        }
        if ($request->routeIs('admin.navigation.update')) {
            \App\Support\Admin\SiteNavigation::clearCache();
        }

        return to_route($request->routeIs('admin.navigation.update') ? 'admin.navigation.index' : 'admin.master-data.index', ['category' => $masterDataOption->category])->with('status', 'Value updated.');
    }

    public function destroy(Request $request, MasterDataOption $masterDataOption): RedirectResponse
    {
        abort_unless($request->user()?->is_admin === true, 403);
        abort_unless($masterDataOption->category === QuestionTypeMasterData::CATEGORY, 404);
        // Remove only the authoring catalog entry; question records retain their stable scoring code.
        $masterDataOption->delete();

        return to_route('admin.master-data.index', ['category' => QuestionTypeMasterData::CATEGORY])->with('status', 'Question type removed from Master Data. Existing questions are unchanged.');
    }
}
