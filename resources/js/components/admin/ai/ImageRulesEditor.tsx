import { Check, ImageIcon, Lock, Plus, X } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { GenerationProgress, GenerationUsage, type GenUsage } from './GenerationUsage';
import { applicationUrl } from '@/lib/application-url';

/** Keys match app/Domain/AI/Services/ImageRules.php. */
export type ImageRules = {
    styles: string[];
    composition: string;
    mood: string;
    people: string;
    icons: string;
    colors: string[];
    avoid: string[];
};

export const defaultImageRules = (styles = ['editorial']): ImageRules => ({
    styles,
    composition: 'auto',
    mood: 'auto',
    people: 'allowed',
    icons: 'none',
    colors: [],
    avoid: ['Busy backgrounds', 'Unrelated symbols'],
});

export function Switch({ label, checked, onChange }: { label: string; checked: boolean; onChange: (value: boolean) => void }) {
    return (
        <label className="pm-setup-switch">
            <span>{label}</span>
            <input type="checkbox" role="switch" checked={checked} onChange={(event) => onChange(event.target.checked)} />
        </label>
    );
}

// The first four are always offered; the rest sit behind "More styles".
const STYLES = [
    ['editorial', 'Editorial illustration'],
    ['3d', '3D conceptual'],
    ['flat', 'Flat vector'],
    ['photo', 'Photography'],
    ['isometric', 'Isometric'],
    ['line', 'Line art'],
    ['watercolor', 'Watercolour'],
    ['monochrome', 'Monochrome + cyan'],
    ['minimal', 'Minimal'],
    ['abstract', 'Abstract data'],
];
const COMPOSITIONS = [['auto', 'Let AI decide'], ['focal', 'One clear focal point'], ['environment', 'Wide setting view'], ['closeup', 'Close-up detail'], ['overhead', 'Overhead view'], ['layered', 'Layered depth']];
const MOODS = [['auto', 'Let AI decide'], ['calm', 'Calm'], ['optimistic', 'Optimistic'], ['energetic', 'Energetic'], ['serious', 'Serious']];
const PEOPLE = [['allowed', 'Allowed when relevant'], ['faceless', 'No faces'], ['none', 'No people']];
const ICONS = [['line', 'Rounded line icons'], ['solid', 'Solid icons'], ['none', 'No icons']];
const AVOID = ['Faces', 'Busy backgrounds', 'Unrelated symbols', 'Screens and dashboards', 'Meeting rooms', 'Handshakes'];
const SAMPLES = [
    ['priorities', 'Managing conflicting priorities'],
    ['delay', 'A supplier delay'],
    ['stakeholder', 'A late stakeholder change'],
    ['ai-adoption', 'AI in status reporting'],
];

function Select({ id, label, value, options, onChange }: { id: string; label: string; value: string; options: string[][]; onChange: (value: string) => void }) {
    return (
        <div className="pm-img-field">
            <label htmlFor={id}>{label}</label>
            <select id={id} value={value} onChange={(event) => onChange(event.target.value)}>
                {options.map(([option, title]) => (
                    <option key={option} value={option}>{title}</option>
                ))}
            </select>
        </div>
    );
}

const ratio = (size?: string) => {
    const [width, height] = (size ?? '').split('x').map(Number);
    if (!width || !height) return '16:9';
    let a = width;
    let b = height;
    while (b) [a, b] = [b, a % b];
    return `${width / a}:${height / a}`;
};

type Props = {
    id: string;
    title?: string;
    action?: ReactNode;
    notice?: ReactNode;
    size?: string;
    value: ImageRules;
    onChange: (value: ImageRules) => void;
    instructions: string;
    onInstructions: (value: string) => void;
    previewPath: string;
    disabled?: boolean;
    error?: string;
};

export function ImageRulesEditor({ id, title, action, notice, size, value, onChange, instructions, onInstructions, previewPath, disabled, error }: Props) {
    const [sample, setSample] = useState(SAMPLES[0][0]);
    const [own, setOwn] = useState('');
    const [seed, setSeed] = useState(0);
    const [single, setSingle] = useState(value.styles.length === 1);
    const [more, setMore] = useState(false);
    const [busy, setBusy] = useState<'prompt' | 'image' | null>(null);
    const [result, setResult] = useState<{ prompt?: string; image?: string; usage?: GenUsage; message?: string }>({});
    const set = (patch: Partial<ImageRules>) => onChange({ ...value, ...patch });
    const oneStyle = single && value.styles.length === 1;
    const chooseStyle = (key: string) => {
        if (oneStyle) set({ styles: [key] });
        else if (!value.styles.includes(key)) set({ styles: [...value.styles, key] });
        else if (value.styles.length > 1) set({ styles: value.styles.filter((entry) => entry !== key) });
    };
    const addAvoid = (item: string) => {
        if (item && !value.avoid.includes(item) && value.avoid.length < 12) set({ avoid: [...value.avoid, item] });
        setOwn('');
    };
    const preview = async (generate: boolean) => {
        setBusy(generate ? 'image' : 'prompt');
        setResult((current) => ({ image: current.image, usage: current.usage }));
        try {
            const token = document.cookie.split('; ').find((item) => item.startsWith('XSRF-TOKEN='))?.split('=')[1] ?? '';
            const response = await fetch(applicationUrl(previewPath), {
                method: 'POST',
                credentials: 'same-origin',
                headers: { Accept: 'application/json', 'Content-Type': 'application/json', 'X-XSRF-TOKEN': decodeURIComponent(token) },
                body: JSON.stringify({ image_rules: value, instructions, sample, seed, generate }),
            });
            const data = await response.json().catch(() => null);
            if (response.ok && data) {
                setResult((current) => ({ prompt: data.prompt, image: data.image ?? current.image, usage: data.usage ?? current.usage }));
                // The next test shows the next allowed style.
                if (generate) setSeed((current) => (current + 1) % 1000);
            } else {
                setResult((current) => ({ image: current.image, message: response.status === 429 ? 'Too many requests. Wait a minute and try again.' : (data?.message ?? `The request failed (${response.status}).`) }));
            }
        } catch {
            setResult((current) => ({ image: current.image, message: 'The server could not be reached.' }));
        } finally {
            setBusy(null);
        }
    };

    return (
        <div className="pm-setup-columns pm-image-rules">
            <div className="pm-img-card">
            <fieldset className="pm-img-fields" disabled={disabled}>
                <legend className="sr-only">Image settings</legend>
                <div className="pm-img-head">
                    <div>
                        <h2>{title ?? 'Visual identity'}</h2>
                        {notice}
                    </div>
                    {action}
                </div>

                <section className="pm-img-section" aria-labelledby={`${id}-style`}>
                    <div className="pm-img-section-head">
                        <h3 id={`${id}-style`}>Style</h3>
                        <div className="pm-setup-segment" role="group" aria-label="Visual direction">
                            <button type="button" aria-pressed={!oneStyle} onClick={() => setSingle(false)}>Rotate styles</button>
                            <button type="button" aria-pressed={oneStyle} onClick={() => { setSingle(true); set({ styles: value.styles.slice(0, 1) }); }}>One style</button>
                        </div>
                    </div>
                    <p>{oneStyle ? 'Every cover uses this style.' : 'AI takes turns between the selected styles.'}</p>
                    <div className="pm-img-tiles" role="group" aria-label="Allowed styles">
                        {STYLES.filter(([key], index) => index < 4 || more || value.styles.includes(key)).map(([key, label]) => (
                            <label key={key} className={value.styles.includes(key) ? 'is-on' : ''}>
                                <input className="sr-only" type={oneStyle ? 'radio' : 'checkbox'} checked={value.styles.includes(key)} onChange={() => chooseStyle(key)} />
                                <span>{label}</span>
                                <Check size={16} aria-hidden="true" />
                            </label>
                        ))}
                    </div>
                    <button type="button" className="pm-img-text" aria-expanded={more} onClick={() => setMore(!more)}>{more ? 'Show fewer styles' : 'Show all styles'}</button>
                </section>

                <section className="pm-img-section" aria-labelledby={`${id}-scene`}>
                    <h3 id={`${id}-scene`}>Scene</h3>
                    <div className="pm-img-grid">
                        <Select id={`${id}-composition`} label="Composition" value={value.composition} options={COMPOSITIONS} onChange={(composition) => set({ composition })} />
                        <Select id={`${id}-mood`} label="Mood" value={value.mood} options={MOODS} onChange={(mood) => set({ mood })} />
                        <Select id={`${id}-people`} label="People" value={value.people} options={PEOPLE} onChange={(people) => set({ people })} />
                        <Select id={`${id}-icons`} label="Icon style" value={value.icons} options={ICONS} onChange={(icons) => set({ icons })} />
                    </div>
                    <p>Aspect ratio {ratio(size)}{size ? ` (${size})` : ''}, set by the image connection.</p>
                </section>

                <section className="pm-img-section" aria-labelledby={`${id}-colors`}>
                    <h3 id={`${id}-colors`}>Brand colours</h3>
                    <div className="pm-img-colors">
                        {value.colors.map((color, index) => (
                            <span key={index}>
                                <input type="color" aria-label={`Brand colour ${index + 1}`} value={color} onChange={(event) => set({ colors: value.colors.map((entry, i) => (i === index ? event.target.value : entry)) })} />
                                <code>{color.toUpperCase()}</code>
                                <button type="button" aria-label={`Remove colour ${color}`} onClick={() => set({ colors: value.colors.filter((_, i) => i !== index) })}><X size={16} aria-hidden="true" /></button>
                            </span>
                        ))}
                        {value.colors.length < 4 && (
                            <button type="button" onClick={() => set({ colors: [...value.colors, '#5736d9'] })}><Plus size={16} aria-hidden="true" /> Add colour</button>
                        )}
                    </div>
                    {!value.colors.length && <p>No colours chosen, so AI picks them.</p>}
                </section>

                <section className="pm-img-section" aria-labelledby={`${id}-rules`}>
                    <h3 id={`${id}-rules`}>Instructions</h3>
                    <div className="pm-img-field">
                        <label htmlFor={`${id}-instructions`}>Image instructions (optional)</label>
                        <textarea id={`${id}-instructions`} rows={3} maxLength={4000} value={instructions} onChange={(event) => onInstructions(event.target.value)} placeholder="For example: use visual metaphors related to the topic." />
                    </div>
                    <div className="pm-img-field">
                        <label htmlFor={`${id}-avoid`}>Avoid</label>
                        <div className="pm-img-tags">
                            {value.avoid.map((item) => (
                                <span key={item}>
                                    {item}
                                    <button type="button" aria-label={`Stop avoiding ${item}`} onClick={() => set({ avoid: value.avoid.filter((entry) => entry !== item) })}><X size={14} aria-hidden="true" /></button>
                                </span>
                            ))}
                            <input id={`${id}-avoid`} type="text" maxLength={40} value={own} placeholder="Type and press Enter" onChange={(event) => setOwn(event.target.value)} onKeyDown={(event) => { if (event.key === 'Enter') { event.preventDefault(); addAvoid(own.trim()); } }} />
                        </div>
                    </div>
                    {AVOID.some((item) => !value.avoid.includes(item)) && (
                        <div className="pm-img-suggestions">
                            <span>Suggestions</span>
                            {AVOID.filter((item) => !value.avoid.includes(item)).map((item) => (
                                <button key={item} type="button" onClick={() => addAvoid(item)}><Plus size={14} aria-hidden="true" />{item}</button>
                            ))}
                        </div>
                    )}
                    <p className="pm-img-locked"><Lock size={14} aria-hidden="true" /> Text, watermarks, logos and identifiable real people are always blocked.</p>
                </section>
                {error && <p role="alert" className="pm-admin-error">{error}</p>}
            </fieldset>
            </div>
            <aside className="pm-img-card pm-img-preview">
                <div className="pm-img-head">
                    <h2>Test &amp; preview</h2>
                </div>
                <div className="pm-img-field">
                    <label htmlFor={`${id}-sample`}>Sample topic</label>
                    <select id={`${id}-sample`} value={sample} onChange={(event) => setSample(event.target.value)}>
                        {SAMPLES.map(([key, label]) => (
                            <option key={key} value={key}>{label}</option>
                        ))}
                    </select>
                </div>
                <div className="pm-img-canvas" aria-live="polite" style={{ aspectRatio: ratio(size).replace(':', ' / ') }}>
                    {result.image ? (
                        <img src={result.image} alt="Test cover made with these settings" />
                    ) : (
                        <div>
                            <ImageIcon size={28} aria-hidden="true" />
                            <span>{busy === 'image' ? 'The image appears here.' : 'No test image yet'}</span>
                        </div>
                    )}
                </div>
                {busy === 'image' ? <GenerationProgress title="Generating test image" /> : <GenerationUsage usage={result.usage} />}
                <button type="button" className="pm-admin-button pm-img-generate" disabled={busy !== null} onClick={() => preview(true)}>
                    {busy === 'image' ? 'Generating…' : 'Generate test image'}
                </button>
                <p>Uses your unsaved choices. This is a paid image request and the image is not stored.</p>
                {result.message && <p role="alert" className="pm-admin-error">{result.message}</p>}
                <details onToggle={(event) => { if (event.currentTarget.open) preview(false); }}>
                    <summary>View generated prompt</summary>
                    <pre tabIndex={0}>{result.prompt ?? 'Loading…'}</pre>
                </details>
            </aside>
        </div>
    );
}
