import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read = p => readFileSync(new URL(`../../${p}`, import.meta.url),'utf8');
const login = read('resources/js/pages/auth/login.tsx');
const step1 = read('resources/js/pages/auth/RegisterStep1.tsx');
const mobile = read('resources/js/pages/auth/RegisterStepMobile.tsx');
const profile = read('resources/js/pages/auth/RegisterStep2.tsx');
const plan = read('resources/js/pages/auth/RegisterStep3.tsx');
const complete = read('resources/js/pages/auth/RegisterStepComplete.tsx');
const layout = read('resources/js/layouts/pm/OnboardingLayout.tsx');
const controls = read('resources/js/components/onboarding/VerificationFields.tsx');
const backend = read('app/Http/Controllers/Auth/MemberLoginCodeController.php');
const sms = read('app/Http/Controllers/Auth/MobileVerificationController.php');
const controller = read('app/Http/Controllers/Onboarding/OnboardingController.php');
const registration = read('app/Actions/Fortify/CreateNewUser.php');
const routes = read('routes/application.php');
const css = read('resources/css/pm-signup.css');
test('password login uses Fortify and OTP uses the verification screen',()=>{
    for(const label of ['Password','Login with OTP','Verify your login','Welcome back']) assert.ok(login.includes(label));
    assert.match(login,/verificationRequest\('\/api\/auth\/login-code'/); assert.match(login,/verification\.post\(applicationUrl\('\/login\/verify-code'\)/);
    assert.match(login,/form\.reset\('password'\)/); assert.match(login,/Forgot password\?/); assert.match(login,/Remember me/);
});
test('three verification screens share six-digit OTP and real clock',()=>{
    for(const source of [login,step1,mobile]) assert.match(source,/<VerificationFields/);
    assert.match(controls,/maxLength=\{6\}/); assert.match(controls,/autoComplete="one-time-code"/); assert.match(controls,/Array\.from\(\{ length: 6 \}/);
    assert.match(controls,/X-CSRF-TOKEN/); assert.match(controls,/clearInterval/);
});
test('member OTP remains hashed, time-limited, single use and account-bound',()=>{
    for(const pattern of [/random_int\(100000, 999999\)/,/hash_hmac\('sha256'/,/hash_equals/,/Cache::add\('member-login-used:/,/\$this->limit\(\$key, 5,/,/where\('is_admin', false\)/,/whereNotNull\('email_verified_at'\)/,/session\(\)->regenerate\(\)/,/TwoFactorAuthenticationChallenged/]) assert.match(backend,pattern);
    assert.match(read('app/Providers/FortifyServiceProvider.php'),/if \(! \$isAdminEntry && ! \\App\\Support\\ApplicationPath::matches\(\$request, 'login'\)\) \{\s*return null;/);
    assert.doesNotMatch(backend,/development_code|FIXED_CODE/);
});
test('mobile verifies with provider and server-side account creation cannot bypass it',()=>{
    assert.match(sms,/VerificationCheck/); assert.match(sms,/!== 'approved'/); assert.match(sms,/withBasicAuth/); assert.match(sms,/signup_verified_mobile/);
    assert.match(registration,/MobileVerification::required\(\) && ! \$mobile/); assert.match(controller,/MobileVerification::verifiedPhone/);
    assert.match(read('app/Http/Requests/Onboarding/SaveProfileRequest.php'),/MobileVerification::verifiedPhone/);
    assert.match(read('config/pmwaypoint.php'),/PMC_SIGNUP_MOBILE_VERIFICATION', false/);
});
test('four-stage design is conditional on real mobile configuration, not fake completion',()=>{
    assert.match(layout,/\['Email', 'Mobile', 'Account', 'Membership'\]/); assert.match(layout,/aria-current=\{index \+ 1 === current/);
    assert.match(step1,/step=\{1\}/); assert.match(mobile,/step=\{2\}/); assert.match(profile,/step=\{3\}/); assert.match(plan,/step=\{4\}/);
    assert.match(complete,/emailVerified &&/); assert.match(complete,/mobileVerified &&/);
    assert.match(controller,/to_route\('join.complete'\)/); assert.match(routes,/\/join\/complete/);
});
test('account fields, security and legal versions remain implemented',()=>{
    for(const label of ['First name','Last name','Gender','Date of birth','Account security']) assert.ok(profile.includes(label));
    assert.doesNotMatch(profile,/forceFormData/); assert.match(profile,/legalVersions\.terms/); assert.match(profile,/SignupPasswordRequirements/);
    assert.doesNotMatch(controller,/quarantine\/resumes/); assert.match(read('app/Domain/Identity/Actions/CompleteProfessionalProfile.php'),/signup_personal/);
});
test('no mock UI, scoped central design and responsive controls',()=>{
    for(const source of [login,step1,mobile,profile,plan,complete]) assert.doesNotMatch(source,/Restart demo|Use sample|Interactive prototype|dashboard \(demo\)/);
    for(const pattern of [/--pm-auth-v8-card-width/,/--pm-auth-v8-wide-width/,/\.pm-signup \.signup-login-switch/,/grid-template-columns:repeat\(6,minmax\(0,1fr\)\)/,/@media\(max-width:767px\)/]) assert.match(css,pattern);
});

test('signup only collects requested personal fields and preserves existing professional data',()=>{
    for(const label of ['Professional details','Certifications','Non-binary','Prefer to self-describe']) assert.ok(!profile.includes(label));
    assert.match(profile,/label="Gender" required/); assert.match(profile,/label="Date of birth" required/);
    const request = read('app/Http/Requests/Onboarding/SaveProfileRequest.php');
    assert.match(request,/'gender' => \['required', Rule::in\(\['Male', 'Female'\]\)\]/);
    assert.match(request,/'date_of_birth' => \['required', 'date_format:Y-m-d', 'before_or_equal:today'\]/);
    assert.match(profile,/label="Company name" required/); assert.match(profile,/label="Profession" required/);
    assert.match(request,/'company' => \['required', 'string', 'max:160'\]/); assert.match(request,/'profession' => \['required', 'string', 'max:80'\]/);
    // Professions are the only managed list used at sign-up; experience and certifications stay out of it.
    assert.match(controller,/SignupMasterData::professions\(\)/); assert.doesNotMatch(controller,/SignupMasterData::options|certifications\(\)->get/);
    assert.doesNotMatch(read('app/Domain/Identity/Actions/CompleteProfessionalProfile.php'),/certifications\(\)->delete/);
    assert.match(mobile,/BD \+880/); assert.doesNotMatch(mobile,/US\/CA|UK \+44|prefixes/);
});
test('removes redundant notices without removing expiration enforcement',()=>{
    for(const text of ['After your password is verified','No password required','Complimentary access does not create a paid subscription','separate verification code by SMS','Code valid for']) assert.ok(![login,plan,mobile,controls].some(source=>source.includes(text)));
    assert.match(controls,/Code expired/); assert.match(login,/!clock.minutes/); assert.match(backend,/expires_at/);
    assert.match(login,/signup-error-alert/); assert.match(login,/aria-describedby/); assert.match(css,/--pm-guide-text-control/);
});

test('signup personal fields stack vertically and resume upload is not accepted',()=>{
    const section = profile.match(/<section aria-label="Personal information">([\s\S]*?)<\/section>/)?.[1];
    assert.ok(section); assert.match(section,/className="signup-fields-stack"/);
    assert.deepEqual([...section.matchAll(/label="([^"]+)"/g)].map(m=>m[1]),['First name','Last name','Gender','Date of birth']);
    assert.match(css,/\.pm-signup \.signup-fields-stack \{ display:flex; flex-direction:column; gap:var\(--space-4\);/);
    assert.doesNotMatch(profile,/signup-resume|type="file"|forceFormData|fileError/);
    assert.match(read('app/Http/Requests/Onboarding/SaveProfileRequest.php'), /'resume' => \['prohibited'\]/);
    assert.doesNotMatch(controller,/hasFile\('resume'\)|resumePath/);
    assert.doesNotMatch(read('app/Domain/Identity/Actions/CompleteProfessionalProfile.php'), /resume_path|Storage::/);
});


test('login and every registration stage keep the shared offer bar and dialog',()=>{
    const frame = read('resources/js/layouts/pm/AuthPageFrame.tsx');
    assert.match(frame,/const label = rewardPromotion\?\.discountLabel;/);
    assert.match(frame,/\{label && <HomeOfferBar discountLabel=\{label\}/);
    assert.match(frame,/<RewardOfferProvider discountLabel=\{label\}/);
    assert.match(login,/<AuthPageFrame/); assert.match(layout,/<AuthPageFrame/);
});
test('password login is available in every environment without email OTP',()=>{
    const provider = read('app/Providers/FortifyServiceProvider.php');
    assert.match(login,/if \(mode === 'password'\) \{\s*form\.post\(applicationUrl\('\/login'\)/);
    assert.doesNotMatch(login,/localPasswordLogin|Password \+ OTP|Continue to verification/);
    assert.doesNotMatch(provider,/localPasswordLogin|pmwaypoint.local_password_login/);
    assert.match(provider,/Hash::check/);
    assert.match(provider,/\$user->is_admin !== \$isAdminEntry/);
    assert.match(provider,/\$user->status !== 'active'/);
    assert.match(provider,/\$user->email_verified_at === null/);
    assert.match(login,/mode: 'otp', remember: form.data.remember/);
    assert.match(backend,/'mode' => \['required', 'in:otp'\]/);
    assert.match(backend,/'password' => \['prohibited'\]/);
    assert.match(backend,/\$mail->send\(\$email, new SignupVerificationCode\(\$code, login: true\)/);
});
test('delivery failures cannot authenticate and passwordless resends retain their privacy and binding',()=>{
    assert.match(backend,/\$delivered = false;/);
    assert.match(backend,/\$mail->send[\s\S]*?\$delivered = true;/);
    assert.match(backend,/'delivered' => \$delivered/);
    assert.match(backend,/! \(\$challenge\['delivered'\] \?\? false\)/);
    assert.match(backend,/If this email is eligible, a login code will be sent/);
    assert.match(login,/destinationLabel="Email address"/);
    assert.match(backend,/\['log', 'array', 'failover'\]/);
});


test('login method switches retain the password input without exposing it in OTP mode',()=>{
    assert.match(login,/className="signup-login-password" hidden=\{mode !== 'password'\}/);
    assert.doesNotMatch(login,/\{mode === 'password' && <SignupField id="password"/);
    assert.match(login,/name="password"[\s\S]*?required=\{mode === 'password'\}/);
    assert.match(login,/visible=\{mode === 'password' && visible\}/);
    assert.match(login,/disabled=\{blocked \|\| mode !== 'password'\}/);
    assert.match(login,/mode: 'otp', remember: form.data.remember/);
    assert.match(css,/\.pm-login-v8 \.signup-login-password\[hidden\] \{ display:none; \}/);
});
test('selecting the active login method is a no-op and switching clears sensitive state',()=>{
    const change = login.match(/function changeMode\([^)]*\) \{([\s\S]*?)\n    \}/)?.[1];
    assert.ok(change);
    assert.match(change,/if \(blocked \|\| mode === value\) return;/);
    assert.match(change,/form.reset\('password'\);[\s\S]*setVisible\(false\);[\s\S]*setMode\(value\);/);
    assert.match(login,/onClick=\{\(\) => changeMode\(value\)\}/);
});
test('password autofill shadow is not animated and autocomplete remains available',()=>{
    assert.match(css,/\.pm-login-v8 \.signup-login-password \.signup-input \{ transition-property:border-color; \}/);
    assert.match(login,/name="email"[\s\S]*?autoComplete="username"/);
    assert.match(login,/name="password"[\s\S]*?autoComplete="current-password"/);
});
