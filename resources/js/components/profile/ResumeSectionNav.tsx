import { useEffect, useRef, useState } from 'react';
import { Check } from 'lucide-react';

/** Shortcuts to every part of the form. The current one follows the page as it scrolls. */
export function ResumeSectionNav({ sections, onSelect }: { sections: { id: string; label: string; filled: boolean }[]; onSelect: (id: string) => void }) {
    const list = useRef<HTMLDivElement>(null);
    const [current, setCurrent] = useState(sections[0]?.id);
    const ids = sections.map(section => section.id).join(',');
    useEffect(() => {
        let frame = 0;
        const update = () => {
            frame = 0;
            // The last section that has passed the upper third of the screen is the one being read.
            const line = window.innerHeight * .35;
            const passed = ids.split(',').filter(id => (document.getElementById(`resume-${id}`)?.getBoundingClientRect().top ?? Infinity) <= line);
            setCurrent(passed[passed.length - 1] ?? ids.split(',')[0]);
        };
        const onScroll = () => { frame ||= requestAnimationFrame(update); };
        update();
        window.addEventListener('scroll', onScroll, { passive: true });
        return () => { window.removeEventListener('scroll', onScroll); cancelAnimationFrame(frame); };
    }, [ids]);
    useEffect(() => {
        const node = list.current, active = node?.querySelector<HTMLElement>('[aria-current="true"]');
        if (node && active) node.scrollTo({ left: active.offsetLeft - (node.clientWidth - active.offsetWidth) / 2, behavior: 'smooth' });
    }, [current]);
    return <nav className="career-section-nav" aria-label="Resume sections"><div ref={list}>
        {sections.map(section => <button key={section.id} type="button" aria-current={current === section.id ? 'true' : undefined} onClick={() => onSelect(section.id)}>
            {section.filled && <Check aria-hidden="true"/>}{section.label}{section.filled && <span className="sr-only">Filled</span>}
        </button>)}
    </div></nav>;
}
