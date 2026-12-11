import { applicationUrl } from '@/lib/application-url';
import { router } from '@inertiajs/react';
import { KeyRound } from 'lucide-react';
import { destroy } from '@/actions/Laravel/Passkeys/Http/Controllers/PasskeyRegistrationController';
import { MemberSettingsHeading } from '@/components/dashboard/MemberSettingsPage';
import PasskeyItem from '@/components/passkey-item';
import PasskeyRegistration from '@/components/passkey-register';
import type { Passkey } from '@/types/auth';

export type Props = {
    canManagePasskeys?: boolean;
    passkeys?: Passkey[];
};

const EmptyState = () => {
    return (
        <div className="pm-member-settings-empty">
            <div className="pm-member-settings-empty-icon">
                <KeyRound className="h-7 w-7 text-muted-foreground" />
            </div>
            <p className="pm-member-settings-card-title">No passkeys yet</p>
            <p className="pm-member-settings-description">
                Add a passkey to sign in without a password
            </p>
        </div>
    );
};

export default function ManagePasskeys(props: Props) {
    const passkeys = props.passkeys ?? [];

    const handleDelete = (id: number, onError: () => void) => {
        router.delete(applicationUrl(destroy.url(id)), {
            preserveScroll: true,
            onError,
        });
    };

    const handleRegisterSuccess = () => {
        router.reload();
    };

    if (!(props.canManagePasskeys ?? false)) {
        return null;
    }

    return (
        <section className="pm-member-settings-card">
            <MemberSettingsHeading
                title="Passkeys"
                description="Manage your passkeys for passwordless sign-in"
            />

            <div className="pm-member-settings-passkey-list">
                {passkeys.length > 0 ? (
                    passkeys.map((passkey) => (
                        <PasskeyItem
                            key={passkey.id}
                            passkey={passkey}
                            onDelete={handleDelete}
                        />
                    ))
                ) : (
                    <EmptyState />
                )}
            </div>

            <PasskeyRegistration onSuccess={handleRegisterSuccess} />
        </section>
    );
}
