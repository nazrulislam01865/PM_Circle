import { applicationUrl } from '@/lib/application-url';
import { MemberSettingsHeading, MemberSettingsPage } from '@/components/dashboard/MemberSettingsPage';
import { Form, Head } from '@inertiajs/react';
import { useRef } from 'react';
import SecurityController from '@/actions/App/Http/Controllers/Settings/SecurityController';
import InputError from '@/components/input-error';
import PasswordInput from '@/components/password-input';
import { Button } from '@/components/ui/button';
import { GoogleMark } from '@/components/onboarding/GoogleAuthOption';
import { Label } from '@/components/ui/label';
import { edit } from '@/routes/security';
import type { Props as ManagePasskeysProps } from '@/components/manage-passkeys';
import ManagePasskeys from '@/components/manage-passkeys';
import type { Props as ManageTwoFactorProps } from '@/components/manage-two-factor';
import ManageTwoFactor from '@/components/manage-two-factor';

// oxfmt-ignore
type Props = {
    passwordRules: string;
    googleAuthEnabled?: boolean;
    googleAccountLinked?: boolean;
    googleAuthError?: string | null;
    googleAuthStatus?: string | null;
    googleLinkCsrfToken?: string;

} & ManagePasskeysProps &
    ManageTwoFactorProps;

export default function Security(props: Props) {
    const passwordInput = useRef<HTMLInputElement>(null);
    const currentPasswordInput = useRef<HTMLInputElement>(null);

    return (
        <MemberSettingsPage active="security">
            <Head title="Security settings" />

            <section className="pm-member-settings-card">
                <MemberSettingsHeading
                    title="Update password"
                    description="Ensure your account is using a long, random password to stay secure"
                />

                <Form
                    {...applicationUrl(SecurityController.update.form())}
                    options={{
                        preserveScroll: true,
                    }}
                    resetOnError={[
                        'password',
                        'password_confirmation',
                        'current_password',
                    ]}
                    resetOnSuccess
                    onError={(errors) => {
                        if (errors.password) {
                            passwordInput.current?.focus();
                        }

                        if (errors.current_password) {
                            currentPasswordInput.current?.focus();
                        }
                    }}
                    className="pm-member-settings-form"
                >
                    {({ errors, processing }) => (
                        <>
                            <div className="pm-member-settings-field">
                                <Label htmlFor="current_password">
                                    Current password
                                </Label>

                                <PasswordInput
                                    id="current_password"
                                    ref={currentPasswordInput}
                                    name="current_password"
                                    className="block w-full"
                                    autoComplete="current-password"
                                    placeholder="Current password"
                                />

                                <InputError message={errors.current_password} />
                            </div>

                            <div className="pm-member-settings-field">
                                <Label htmlFor="password">New password</Label>

                                <PasswordInput
                                    id="password"
                                    ref={passwordInput}
                                    name="password"
                                    className="block w-full"
                                    autoComplete="new-password"
                                    placeholder="New password"
                                    passwordrules={props.passwordRules}
                                />

                                <InputError message={errors.password} />
                            </div>

                            <div className="pm-member-settings-field">
                                <Label htmlFor="password_confirmation">
                                    Confirm password
                                </Label>

                                <PasswordInput
                                    id="password_confirmation"
                                    name="password_confirmation"
                                    className="block w-full"
                                    autoComplete="new-password"
                                    placeholder="Confirm password"
                                    passwordrules={props.passwordRules}
                                />

                                <InputError
                                    message={errors.password_confirmation}
                                />
                            </div>

                            <div className="pm-member-settings-actions">
                                <Button
                                    disabled={processing}
                                    data-test="update-password-button"
                                >
                                    Save
                                </Button>
                            </div>
                        </>
                    )}
                </Form>
            </section>

            {(props.googleAuthEnabled || props.googleAccountLinked || props.googleAuthError || props.googleAuthStatus) && (
                <section className="pm-member-settings-card">
                    <MemberSettingsHeading
                        title="Google sign-in"
                        description="Manage your optional Google sign-in method. Linking does not change your PMwaypoint email address or membership."
                    />
                    {props.googleAuthError && <p role="alert" className="pm-validation-error">{props.googleAuthError}</p>}
                    {props.googleAuthStatus && <p role="status">{props.googleAuthStatus}</p>}
                    {props.googleAccountLinked ? <p role="status">Google account connected.{!props.googleAuthEnabled && ' Google sign-in is currently unavailable.'}</p> : props.googleAuthEnabled && props.googleLinkCsrfToken ? (
                        <form method="post" action={applicationUrl('/auth/google/link')} className="pm-member-settings-actions">
                            <input type="hidden" name="_token" value={props.googleLinkCsrfToken}/>
                            <Button type="submit" variant="outline"><GoogleMark/> Connect Google account</Button>
                        </form>
                    ) : null}
                    {!props.googleAccountLinked && props.googleAuthEnabled && <p className="text-sm text-muted-foreground">For your security, you may need to confirm your password before connecting Google.</p>}
                </section>
            )}

            <ManageTwoFactor
                canManageTwoFactor={props.canManageTwoFactor}
                requiresConfirmation={props.requiresConfirmation}
                twoFactorEnabled={props.twoFactorEnabled}
            />

            <ManagePasskeys
                canManagePasskeys={props.canManagePasskeys}
                passkeys={props.passkeys}
            />
        </MemberSettingsPage>
    );
}

Security.layout = {
    breadcrumbs: [
        {
            title: 'Security settings',
            href: edit(),
        },
    ],
};
