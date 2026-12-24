import { useEffect, useId, useState } from 'react';

export type PhoneCountry = { iso: string; name: string; dial: string; zones: string[] };
export type ContactForm = { phone: string; timezone: string | null; countries: PhoneCountry[] };

const OTHER = 'other';
// Browsers still report a few zones under their former names.
const renamedZones: Record<string, string> = { 'Asia/Calcutta': 'Asia/Kolkata', 'Asia/Katmandu': 'Asia/Kathmandu', 'Asia/Saigon': 'Asia/Ho_Chi_Minh' };

function browserZone(): string {
    try { const zone = Intl.DateTimeFormat().resolvedOptions().timeZone; return renamedZones[zone] ?? zone; } catch { return ''; }
}

function zoneLabel(zone: string): string {
    const name = zone.replace(/_/g, ' ');
    try {
        const offset = new Intl.DateTimeFormat('en-GB', { timeZone: zone, timeZoneName: 'shortOffset' }).formatToParts(new Date()).find(part => part.type === 'timeZoneName')?.value;
        return offset && offset !== zone ? `${name} (${offset})` : name;
    } catch { return name; }
}

/** Split a stored number. +1 is shared by the US and Canada, so the time zone decides between them. */
function splitPhone(value: string, countries: PhoneCountry[], zone: string): { iso: string; local: string } | null {
    const compact = value.replace(/^\+\s+/, '+');
    if (!compact.startsWith('+')) return null;
    const longest = Math.max(0, ...countries.filter(({ dial }) => compact.startsWith(dial)).map(({ dial }) => dial.length));
    const matches = countries.filter(({ dial }) => dial.length === longest && compact.startsWith(dial));
    if (!matches.length) return { iso: OTHER, local: compact };
    const country = matches.find(({ zones }) => zones.includes(zone)) ?? matches.find(({ iso }) => iso === 'US') ?? matches[0];
    return { iso: country.iso, local: compact.slice(longest).trim() };
}

export function phoneProblem(value: string): string {
    if (!value.trim()) return 'Add your contact number to save your profile.';
    if (!/^\+[()\d\s.-]+$/.test(value)) return value.startsWith('+') ? 'Use digits only in the phone number.' : 'Start with + and the country code, for example +7 912 345 6789.';
    const digits = value.replace(/\D/g, '');
    if (digits.startsWith('880')) return /^8801[3-9]\d{8}$/.test(digits) ? '' : 'Enter a valid Bangladesh mobile number, for example 1712 345678.';
    return digits.length < 8 || digits.length > 15 ? 'Enter a complete phone number for the selected country.' : '';
}

/** Submits `phone` and `timezone`. Choosing a country also selects its time zone. */
export function ContactPhoneField({ contact, error, timezoneError, onEdit, onValue, numberId }: { contact: ContactForm; error?: string; timezoneError?: string; onEdit?: () => void; onValue?: (phone: string, timezone: string) => void; numberId?: string }) {
    const { countries } = contact;
    const id = useId();
    const allZones = [...new Set(countries.flatMap(({ zones }) => zones)), 'UTC'].sort();
    const [zone, setZone] = useState(() => {
        const guess = contact.timezone ?? browserZone();
        return allZones.includes(guess) ? guess : 'Asia/Dhaka';
    });
    const ownerOf = (value: string) => countries.find(({ zones }) => zones.includes(value))?.iso;
    const [phone, setPhone] = useState(() => splitPhone(contact.phone, countries, zone) ?? { iso: ownerOf(zone) ?? countries[0].iso, local: contact.phone });
    const country = countries.find(({ iso }) => iso === phone.iso);
    // A leading 0 is only dialled inside the country. Italy keeps it.
    const local = country && country.iso !== 'IT' ? phone.local.trim().replace(/^0+/, '') : phone.local.trim();
    const value = !local ? '' : country ? `${country.dial} ${local}` : local;

    // For editors that keep their own state instead of submitting a form.
    useEffect(() => { onValue?.(value, zone); }, [value, zone]); // eslint-disable-line react-hooks/exhaustive-deps

    const chooseCountry = (iso: string) => {
        const next = countries.find(item => item.iso === iso);
        setPhone(current => ({ iso, local: current.local }));
        if (next && !next.zones.includes(zone)) setZone(next.zones[0]);
        onEdit?.();
    };
    const typeNumber = (text: string) => {
        // A pasted or autofilled international number selects its own country.
        const pasted = country && text.trim().startsWith('+') ? splitPhone(text.trim(), countries, zone) : null;
        if (pasted && pasted.iso !== OTHER) {
            const next = countries.find(({ iso }) => iso === pasted.iso);
            if (next && !next.zones.includes(zone)) setZone(next.zones[0]);
            setPhone(pasted);
        } else setPhone(current => ({ ...current, local: text }));
        onEdit?.();
    };
    const chooseZone = (next: string) => {
        setZone(next);
        const owner = ownerOf(next);
        if (owner && !phone.local.trim()) setPhone({ iso: owner, local: '' });
        onEdit?.();
    };

    return <fieldset className="pm-contact-field">
        <legend>Contact number <span className="pm-required" aria-hidden="true">*</span></legend>
        <input type="hidden" name="phone" value={value}/>
        <div className="pm-contact-row">
            <label htmlFor={`${id}-country`}>Country code
                <select id={`${id}-country`} value={phone.iso} onChange={event => chooseCountry(event.target.value)} autoComplete="off">
                    {countries.map(item => <option key={item.iso} value={item.iso}>{item.name} ({item.dial})</option>)}
                    <option value={OTHER}>Other country</option>
                </select>
            </label>
            <label htmlFor={numberId ?? `${id}-number`}>Phone number
                <span className="pm-phone-box">{country && <span className="pm-phone-dial" aria-hidden="true">{country.dial}</span>}
                    <input id={numberId ?? `${id}-number`} data-field="phone" type="tel" inputMode="tel" autoComplete={country ? 'tel-national' : 'tel'} required maxLength={28}
                        placeholder={country?.iso === 'BD' ? '1712 345678' : country ? 'Phone number' : '+7 912 345 6789'} value={phone.local}
                        aria-invalid={!!error} aria-describedby={error ? `${id}-error` : `${id}-hint`} onChange={event => typeNumber(event.target.value)}/>
                </span>
            </label>
            <label htmlFor={`${id}-zone`}>Time zone
                <select id={`${id}-zone`} name="timezone" value={zone} aria-invalid={!!timezoneError} onChange={event => chooseZone(event.target.value)}>
                    {allZones.map(item => <option key={item} value={item}>{zoneLabel(item)}</option>)}
                </select>
            </label>
        </div>
        {error ? <small id={`${id}-error`} className="pm-field-error" role="alert">{error}</small>
            : <small id={`${id}-hint`}>Only you can see this number. The time zone follows the country and sets your notification times.</small>}
        {timezoneError && <small className="pm-field-error" role="alert">{timezoneError}</small>}
    </fieldset>;
}
