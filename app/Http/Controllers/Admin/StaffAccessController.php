<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Models\AdminRole;
use App\Models\User;
use App\Support\Admin\StaffAccess;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Rules\Password;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;

final class StaffAccessController extends Controller
{
    private function rolesFor(Request $request)
    {
        $actor = $request->user();
        return AdminRole::query()->orderByDesc('level')->orderBy('name')->get()
            ->filter(fn (AdminRole $role) => StaffAccess::unrestricted($actor) || $actor->admin_role_id === $role->id || StaffAccess::mayAdminister($actor, $role))
            ->map(fn (AdminRole $role) => [
                ...$role->only(['id', 'name', 'permissions', 'level', 'is_system']),
                'manageable' => StaffAccess::mayAdminister($actor, $role),
                'assignable' => StaffAccess::mayAssign($actor, $role),
            ])->values();
    }

    public function index(Request $request)
    {
        return Inertia::render('admin/StaffAccess', [
            'modules' => StaffAccess::matrixModules(), 'roles' => $this->rolesFor($request),
        ]);
    }

    public function roles(Request $request)
    {
        return Inertia::render('admin/StaffRoles', ['roles' => $this->rolesFor($request)]);
    }

    public function users(Request $request)
    {
        $actor = $request->user();
        $roles = $this->rolesFor($request);
        $assignableIds = $roles->where('assignable', true)->pluck('id');
        return Inertia::render('admin/StaffUsers', [
            'roles' => $roles,
            'staff' => User::query()->where('is_admin', true)->whereNotNull('admin_role_id')
                ->when(! StaffAccess::unrestricted($actor), fn ($query) => $query->where(fn ($q) => $q->whereIn('admin_role_id', $assignableIds)->orWhere('id', $actor->id)))
                ->orderBy('name')->paginate(25, ['id', 'name', 'email', 'status', 'admin_role_id'])
                ->through(fn (User $user) => [
                    ...$user->only(['id', 'name', 'email', 'status', 'admin_role_id']),
                    'manageable' => $user->id !== $actor->id && $assignableIds->contains($user->admin_role_id),
                ]),
        ]);
    }

    /** Serialize rare role/account writes, and re-read the actor after acquiring the lock. */
    private function actor(Request $request, string ...$permissions): User
    {
        AdminRole::query()->where('is_system', true)->lockForUpdate()->sole();
        $actor = User::query()->with('adminRole')->findOrFail($request->user()->id);
        foreach ($permissions as $permission) {
            abort_unless(StaffAccess::allows($actor, $permission), 403);
        }
        abort_unless(StaffAccess::active($actor), 403);
        return $actor;
    }

    private function roleFields(Request $request, User $actor, ?AdminRole $role = null): array
    {
        if (is_string($request->input('name'))) $request->merge(['name' => trim($request->input('name'))]);
        $data = $request->validate([
            'name' => ['required', 'string', 'max:100', Rule::unique('admin_roles', 'name')->ignore($role?->id)],
            'level' => ['sometimes', 'required', 'integer', 'min:1', 'max:99'],
            'permissions' => ['prohibited'], 'is_system' => ['prohibited'],
        ]);
        $data['level'] = (int) ($data['level'] ?? $role?->level ?? 1);
        if (strtolower($data['name']) === 'admin' || AdminRole::query()->whereRaw('LOWER(name) = ?', [Str::lower($data['name'])])->when($role, fn ($q) => $q->where('id', '!=', $role->id))->exists()) {
            throw ValidationException::withMessages(['name' => 'This role name is reserved or already in use.']);
        }
        abort_unless($data['level'] < StaffAccess::level($actor), 403, 'You can only configure lower-level roles.');
        return ['name' => $data['name'], 'level' => $data['level']];
    }

    public function storeRole(Request $request)
    {
        DB::transaction(function () use ($request): void {
            $actor = $this->actor($request, 'roles.view', 'roles.create');
            $role = AdminRole::create([...$this->roleFields($request, $actor), 'permissions' => []]);
            Log::notice('Staff role created', ['actor_id' => $actor->id, 'role_id' => $role->id]);
        });
        return back()->with('status', 'Role created.');
    }

    public function renameRole(Request $request, AdminRole $role)
    {
        DB::transaction(function () use ($request, $role): void {
            $actor = $this->actor($request, 'roles.view', 'roles.edit_all');
            $locked = AdminRole::query()->whereKey($role->id)->lockForUpdate()->firstOrFail();
            abort_unless(StaffAccess::mayAdminister($actor, $locked), 403);
            $locked->update($this->roleFields($request, $actor, $locked));
            Log::notice('Staff role updated', ['actor_id' => $actor->id, 'role_id' => $locked->id]);
        });
        return back()->with('status', 'Role updated.');
    }

    public function destroyRole(Request $request, AdminRole $role)
    {
        DB::transaction(function () use ($request, $role): void {
            $actor = $this->actor($request, 'roles.view', 'roles.delete');
            $locked = AdminRole::query()->whereKey($role->id)->lockForUpdate()->firstOrFail();
            abort_unless(StaffAccess::mayAdminister($actor, $locked), 403);
            if (User::query()->where('admin_role_id', $locked->id)->exists()) {
                throw ValidationException::withMessages(['role' => 'This role is assigned to users. Reassign them before deleting it.']);
            }
            $locked->delete();
            Log::notice('Staff role deleted', ['actor_id' => $actor->id, 'role_id' => $role->id]);
        });
        return back()->with('status', 'Role deleted.');
    }

    public function updateRole(Request $request, AdminRole $role)
    {
        $data = $request->validate([
            'permissions' => ['present', 'array'],
            'permissions.*' => ['string', 'distinct', Rule::in(StaffAccess::assignable())],
            'name' => ['prohibited'], 'level' => ['prohibited'], 'is_system' => ['prohibited'],
        ]);
        $keys = $data['permissions'];
        foreach ($keys as $key) {
            [$module, $action] = explode('.', $key, 2);
            if ($action !== 'view' && ! in_array($module.'.view', $keys, true)) {
                throw ValidationException::withMessages(['permissions' => 'Select View for each module before granting its actions.']);
            }
        }
        DB::transaction(function () use ($request, $role, $keys): void {
            $actor = $this->actor($request, 'access.view', 'access.manage');
            $locked = AdminRole::query()->whereKey($role->id)->lockForUpdate()->firstOrFail();
            abort_unless(StaffAccess::mayAdminister($actor, $locked) && StaffAccess::mayGrant($actor, $keys), 403);
            $before = $locked->permissions;
            $locked->update(['permissions' => $keys]);
            Log::notice('Staff role updated', ['actor_id' => $actor->id, 'role_id' => $locked->id, 'before' => $before, 'after' => $keys]);
        });
        return back()->with('status', 'Role permissions updated.');
    }

    public function storeUser(Request $request)
    {
        if (is_string($request->input('email'))) $request->merge(['email' => Str::lower(trim($request->input('email')))]);
        $data = $request->validate([
            'name' => ['required', 'string', 'max:255'],
            'email' => ['required', 'email', 'max:255', 'unique:users,email'],
            'password' => ['required', 'confirmed', Password::min(8)->letters()->numbers()->symbols()],
            'admin_role_id' => ['required', 'integer', 'exists:admin_roles,id'],
        ]);
        DB::transaction(function () use ($request, $data): void {
            $actor = $this->actor($request, 'staff.view', 'staff.create', 'staff.assign');
            $role = AdminRole::query()->whereKey($data['admin_role_id'])->lockForUpdate()->firstOrFail();
            abort_unless(StaffAccess::mayAssign($actor, $role), 403);
            $user = new User;
            $user->forceFill([
                'name' => $data['name'], 'email' => $data['email'], 'password' => Hash::make($data['password']),
                'is_admin' => true, 'admin_role_id' => $role->id, 'status' => 'active', 'email_verified_at' => now(),
            ])->save();
            Log::notice('Staff account created', ['actor_id' => $actor->id, 'staff_id' => $user->id, 'role_id' => $role->id]);
        });
        return back()->with('status', 'Staff account created. Share credentials privately.');
    }

    public function updateUser(Request $request, User $staff)
    {
        $data = $request->validate([
            'admin_role_id' => ['required', 'integer', 'exists:admin_roles,id'],
            'status' => ['required', Rule::in(['active', 'disabled'])],
        ]);
        DB::transaction(function () use ($request, $staff, $data): void {
            $actor = $this->actor($request, 'staff.view');
            abort_unless(StaffAccess::allows($actor, 'staff.assign') || StaffAccess::allows($actor, 'staff.edit_all'), 403);
            $locked = User::query()->whereKey($staff->id)->lockForUpdate()->firstOrFail();
            abort_unless($locked->is_admin && $locked->admin_role_id !== null && $locked->id !== $actor->id, 403, 'Protected staff account.');
            if ((int) $locked->admin_role_id !== (int) $data['admin_role_id']) abort_unless(StaffAccess::allows($actor, 'staff.assign'), 403);
            if ($locked->status !== $data['status']) abort_unless(StaffAccess::allows($actor, 'staff.edit_all'), 403);
            $roles = AdminRole::query()->whereIn('id', [$locked->admin_role_id, $data['admin_role_id']])->orderBy('id')->lockForUpdate()->get()->keyBy('id');
            abort_unless(StaffAccess::mayAssign($actor, $roles[$locked->admin_role_id]) && StaffAccess::mayAssign($actor, $roles[$data['admin_role_id']]), 403);
            $locked->forceFill([...$data, 'remember_token' => Str::random(60)])->save();
            Log::notice('Staff account access updated', ['actor_id' => $actor->id, 'staff_id' => $locked->id, 'role_id' => $locked->admin_role_id, 'status' => $locked->status]);
            if (config('session.driver') === 'database') DB::table(config('session.table', 'sessions'))->where('user_id', $locked->id)->delete();
        });
        return back()->with('status', 'Staff access updated.');
    }
}
