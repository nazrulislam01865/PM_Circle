/** The prototype's "Your account" menu, in order. Shared by the member header and the Growth layout. */
export const memberAccountLinks = [
    { href: '/settings/profile?view=owner', label: 'My profile' },
    { href: '/dashboard?growth=overview', label: 'My Growth' },
    { href: '/dashboard/resume-assistant', label: 'AI Resume Builder' },
    { href: '/interview-preparation', label: 'AI Interview Prep' },
    { href: '/dashboard/learning/my-learning', label: 'My Learning' },
    { href: '/membership?view=usage', label: 'AI Usage' },
    { href: '/dashboard?growth=saved', label: 'Saved content' },
    { href: '/settings/account', label: 'Account settings' },
    { href: '/settings/profile?tab=privacy', label: 'Privacy' },
    { href: '/membership', label: 'Compare plans' },
    { href: '/membership?view=billing', label: 'Billing' },
    { href: '/help-center', label: 'Help & complaints' },
] as const;
