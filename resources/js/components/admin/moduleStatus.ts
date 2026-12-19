export type ModuleSetting = { public: boolean; members: boolean; message: string };
export type Module = ModuleSetting & { key: string; title: string; description: string; guest: boolean };

/** Modules without public pages have one switch, so only their member setting counts. */
export function moduleOff(module: Module, setting: ModuleSetting): boolean {
    return !setting.members && (!module.guest || !setting.public);
}

export function moduleStatus(module: Module, setting: ModuleSetting): string {
    if (!module.guest) return setting.members ? 'On' : 'Off';
    if (setting.public && setting.members) return 'On for everyone';
    if (setting.members) return 'Registered users only';
    return setting.public ? 'Public visitors only' : 'Off for everyone';
}
