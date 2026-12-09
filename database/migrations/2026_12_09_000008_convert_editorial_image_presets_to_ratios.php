<?php

use App\Support\Admin\EditorialImageRatio;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    public function up(): void
    {
        DB::transaction(function (): void {
            $category = 'editorial_image_ratio';
            $rows = DB::table('master_data_options')->where('category', $category)
                ->orderByDesc('is_active')->orderBy('sort_order')->orderBy('id')->lockForUpdate()->get();
            $groups = [];
            foreach ($rows as $row) {
                $ratio = EditorialImageRatio::normalize(str_replace('x', ':', $row->value));
                if ($ratio === null) {
                    // Preserve any unexpected legacy records outside the selectable catalogue.
                    DB::table('master_data_options')->where('id', $row->id)->update(['category' => 'editorial_image_ratio_legacy']);
                    continue;
                }
                $groups[$ratio][] = $row;
            }
            foreach ($groups as $ratio => $options) {
                // Prefer an existing canonical record; otherwise the first active, ordered entry.
                $winner = collect($options)->first(fn ($row) => $row->value === $ratio) ?? $options[0];
                foreach ($options as $row) {
                    if ($row->id !== $winner->id) {
                        // Archive duplicate proportions without deleting administrator data.
                        DB::table('master_data_options')->where('id', $row->id)->update(['category' => 'editorial_image_ratio_legacy']);
                    }
                }
                DB::table('master_data_options')->where('id', $winner->id)->update(['value' => $ratio]);
            }
        });
    }

    public function down(): void
    {
        // Dimensionless ratios cannot be losslessly converted to a particular resolution.
        // Preserve administrator data and the independently saved connection dimensions.
    }
};
