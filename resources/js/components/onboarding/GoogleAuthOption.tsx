import { applicationUrl } from '@/lib/application-url';
import { SignupButton } from './SignupControls';

// Use the Google brand mark without contacting an external image or script.
export function GoogleMark() {
    return <svg className="signup-google-mark" viewBox="0 0 18 18" aria-hidden="true" focusable="false">
        <path fill="#4285F4" d="M17.64 9.205c0-.638-.057-1.252-.164-1.841H9v3.481h4.844a4.14 4.14 0 0 1-1.796 2.715v2.259h2.909c1.702-1.567 2.683-3.875 2.683-6.614Z"/>
        <path fill="#34A853" d="M9 18c2.43 0 4.467-.806 5.956-2.181l-2.909-2.259c-.806.54-1.836.859-3.047.859-2.344 0-4.328-1.584-5.036-3.711H.957v2.332A9 9 0 0 0 9 18Z"/>
        <path fill="#FBBC05" d="M3.964 10.708a5.41 5.41 0 0 1 0-3.416V4.96H.957a9 9 0 0 0 0 8.08l3.007-2.332Z"/>
        <path fill="#EA4335" d="M9 3.581c1.321 0 2.507.454 3.44 1.346l2.581-2.581C13.463.891 11.425 0 9 0A9 9 0 0 0 .957 4.96l3.007 2.332C4.672 5.165 6.656 3.581 9 3.581Z"/>
    </svg>;
}

export function GoogleAuthOption({ enabled, intent, disabled = false }: { enabled?: boolean; intent: 'login' | 'register'; disabled?: boolean }) {
    if (enabled !== true) return null;

    return <div className="signup-google-option">
        <div className="signup-auth-divider"><span>or</span></div>
        <SignupButton variant="outline" type="button" className="signup-button--full signup-google-button" disabled={disabled}
            onClick={() => window.location.assign(applicationUrl(`/auth/google?intent=${intent}`))}>
            <GoogleMark/>{intent === 'login' ? 'Sign in with Google' : 'Sign up with Google'}
        </SignupButton>
    </div>;
}
