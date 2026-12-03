# Signup single-column personal information

First name, last name, gender and date of birth use the existing full-width stacked form layout. All remain required. Resume upload is removed from signup and prohibited by the onboarding request. The onboarding action no longer writes or deletes resume files. Existing profile uploads and saved resumes are unaffected. Account creation remains transactional; OTP, legal acceptance and password validation are unchanged.

No migration or new dependency is required. Rebuild frontend assets and clear Laravel caches before deployment.

Verification: 18 Node source regression checks passed; four PHP files linted successfully; updated TSX transpiled without syntax diagnostics. Laravel feature tests (including upload rejection and preservation) and the full frontend build require installed dependencies and were not run.
