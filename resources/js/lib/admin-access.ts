import { usePage } from '@inertiajs/react';

export type AdminAccess = {
    unrestricted: boolean;
    level: number;
    permissions: string[];
    navigation: { title: string; href: string; group: string }[];
};

export function useAdminAccess() {
    const { adminAccess } = usePage<{ adminAccess?: AdminAccess | null }>().props;
    return {
        access: adminAccess,
        can: (permission: string) => !!adminAccess && (adminAccess.unrestricted || adminAccess.permissions.includes(permission)),
    };
}
