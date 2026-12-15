<?php

namespace App\Http\Controllers\Admin;

use App\Domain\Billing\Actions\SetTemporaryMembership;
use App\Domain\Billing\Queries\MembershipCatalog;
use App\Domain\Billing\Queries\MembershipDirectory;
use App\Domain\Billing\Queries\MembershipSettings;
use App\Http\Controllers\Controller;
use App\Support\Admin\StaffAccess;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;

final class MembershipAdministrationController extends Controller
{
    public function overview(Request $request, MembershipDirectory $directory, MembershipCatalog $catalog)
    {
        abort_unless(StaffAccess::allows($request->user(), 'membership.view'), 403);
        return Inertia::render('admin/MembershipOverview', [
            'metrics' => fn () => $directory->overview(),
            'plans' => fn () => $catalog->plans(),
            'payments' => fn () => StaffAccess::allows($request->user(), 'billing_payments.view') ? $this->paymentMetrics() : null,
        ]);
    }

    private function paymentMetrics(): array
    {
        // Only verified, fulfilled and unreversed payment orders are collected revenue.
        // Complimentary and simulated refills never qualify.
        $row = DB::table('payment_orders')->selectRaw("COALESCE(SUM(CASE WHEN status = 'paid' AND verified_at IS NOT NULL AND reversed_at IS NULL AND currency = 'BDT' THEN amount_minor ELSE 0 END), 0) AS net_minor, SUM(CASE WHEN status IN ('initiation_unknown', 'fulfillment_review', 'reversal_review') THEN 1 ELSE 0 END) AS review_count")->first();
        return ['netMinor' => (int) $row->net_minor, 'reviewCount' => (int) $row->review_count];
    }

    public function payments(Request $request)
    {
        abort_unless(StaffAccess::allows($request->user(), 'billing_payments.view'), 403);
        $data = $request->validate(['status' => ['nullable', Rule::in(['pending', 'initiation_unknown', 'paid', 'refunded', 'reversal_review', 'fulfillment_review'])],
            'product' => ['nullable', Rule::in(['membership', 'ai_credit'])], 'cursor' => ['nullable', 'string', 'max:512']]);
        $orders = DB::table('payment_orders as orders')->join('users as member', 'member.id', '=', 'orders.user_id')
            ->when(! empty($data['status']), fn ($query) => $query->where('orders.status', $data['status']))
            ->when(! empty($data['product']), fn ($query) => $query->where('orders.product_type', $data['product']))
            // Select the alias before cursor pagination so Laravel resolves the
            // cursor's id to orders.id rather than an ambiguous joined column.
            ->select(['orders.id as id', 'orders.uuid', 'member.name', 'orders.product_type', 'orders.provider', 'orders.status',
                'orders.amount_minor', 'orders.currency', 'orders.verified_at', 'orders.reversed_at', 'orders.created_at'])
            ->orderByDesc('orders.id')->cursorPaginate(25);
        return Inertia::render('admin/MembershipPayments', [
            'orders' => $orders->items(), 'nextCursor' => $orders->nextCursor()?->encode(), 'previousCursor' => $orders->previousCursor()?->encode(),
            'filters' => ['status' => $data['status'] ?? '', 'product' => $data['product'] ?? ''],
        ]);
    }

    public function settings(Request $request)
    {
        abort_unless(StaffAccess::allows($request->user(), 'membership_settings.view'), 403);
        return Inertia::render('admin/MembershipSettings', [
            'settings' => MembershipSettings::snapshot(),
            'suspended' => ! SetTemporaryMembership::honoursExistingGrants(),
        ]);
    }

    public function updateSettings(Request $request)
    {
        abort_unless(StaffAccess::allows($request->user(), 'membership_settings.view') && StaffAccess::allows($request->user(), 'membership_settings.manage'), 403);
        $data = $request->validate(['revision' => ['required', 'integer', 'min:0'], 'signup' => ['required', 'boolean'],
            'switching' => ['required', 'boolean'], 'admin_grants' => ['required', 'boolean'], 'notifications' => ['required', 'boolean']]);
        DB::transaction(function () use ($data, $request): void {
            $row = DB::table('membership_module_access')->where('id', 1)->lockForUpdate()->first(['operational_settings', 'settings_revision']);
            if ((int) $row->settings_revision !== (int) $data['revision']) {
                throw ValidationException::withMessages(['revision' => 'Settings have changed. Reload before saving.']);
            }
            $values = [];
            foreach (MembershipSettings::KEYS as $key) $values[$key] = (bool) $data[$key];
            DB::table('membership_module_access')->where('id', 1)->update([
                'operational_settings' => json_encode($values, JSON_THROW_ON_ERROR), 'settings_revision' => (int) $row->settings_revision + 1,
            ]);
            $actor = (int) $request->user()->id;
            DB::afterCommit(fn () => Log::notice('Membership operational settings updated.', ['actor_id' => $actor, 'settings' => $values, 'revision' => (int) $row->settings_revision + 1]));
        }, 3);
        MembershipSettings::forget();
        return back()->with('status', 'Membership settings saved. Existing terms were not changed.');
    }
}
