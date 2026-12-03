import { Check, X, Circle } from 'lucide-react';

export const passwordCriteria = [
    { label: 'At least 8 characters', test: (value: string) => value.length >= 8 },
    { label: 'One uppercase letter', test: (value: string) => /[A-Z]/.test(value) },
    { label: 'One lowercase letter', test: (value: string) => /[a-z]/.test(value) },
    { label: 'One number', test: (value: string) => /\d/.test(value) },
    { label: 'One special character', test: (value: string) => /[^A-Za-z0-9]/.test(value) },
];

export function meetsPasswordRequirements(password: string, confirmation: string): boolean {
    return passwordCriteria.every(({ test }) => test(password)) && password === confirmation && confirmation.length > 0;
}

export function SignupPasswordRequirements({ password, confirmation, prototype = false }: { password: string; confirmation: string; prototype?: boolean }) {
    if (prototype) {
        const rules = [
            {label: 'At least 8 characters', passed: password.length >= 8},
            {label: 'Uppercase and lowercase', passed: /[A-Z]/.test(password) && /[a-z]/.test(password)},
            {label: 'At least one number', passed: /\d/.test(password)},
            {label: 'At least one symbol', passed: /[^A-Za-z0-9]/.test(password)},
            {label: 'Passwords match', passed: !!password && password === confirmation},
        ];
        return <div id="signup-password-rules" className="signup-password-rules" aria-live="polite" aria-label="Password requirements">{rules.map(({label,passed}) => <span key={label} className={passed ? 'is-valid' : 'is-pending'}>{passed ? <Check size={15}/> : <Circle size={12}/>} {label}</span>)}</div>;
    }
    if (!password && !confirmation) return <p id="signup-password-rules" className="signup-hint">Use at least 8 characters with uppercase, lowercase, number and special character.</p>;
    return <div id="signup-password-rules" className="signup-password-rules" aria-live="polite" aria-label="Password requirements">
        {passwordCriteria.map(({ label, test }) => {
            const passed = test(password);
            return <span key={label} className={passed ? 'is-valid' : 'is-invalid'}>{passed ? <Check size={15} /> : <X size={15} />}{label}</span>;
        })}
        {confirmation.length > 0 && <span className={password === confirmation ? 'is-valid' : 'is-invalid'}>
            {password === confirmation ? <Check size={15} /> : <X size={15} />}
            {password === confirmation ? 'Passwords match' : 'Passwords do not match'}
        </span>}
    </div>;
}
