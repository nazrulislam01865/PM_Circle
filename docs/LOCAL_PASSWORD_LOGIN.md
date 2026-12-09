# Member password login (updated 2026-12-09)

The member login page now offers Password and Login with OTP in all environments. Password login submits directly to Laravel Fortify POST /login; email OTP is a separate method. The former PMC_LOCAL_PASSWORD_LOGIN setting is obsolete. Active, verified member accounts only; admin accounts still use /admin/login. Configured authenticator/recovery-code 2FA is still enforced by Fortify. Signup email verification is unchanged.

Old password+email OTP challenges are no longer accepted; refresh the login page and start again. No migration or environment flag is required.
