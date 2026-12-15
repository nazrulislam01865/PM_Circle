import { ScenarioImage } from '@/components/scenarios/ScenarioImage';
import type { ReactNode } from 'react';
import { Clock3, MessageCircle } from 'lucide-react';
import { ScenarioPublicationMeta } from './ScenarioPublicationMeta';

type ScenarioStory = {
    id: number;
    title: string;
    situation: string;
    known_facts: string[];
    topics: string[];
    published_at: string;
    expires_at?: string | null;
    daily_slot?: string | null;
    cover_image_path?: string | null;
    status: 'published' | 'closed';
    ai_generated: boolean;
};

/** Shared, presentation-only scenario article. No fetching or interaction state. */
export function ScenarioStoryContent({ scenario, actions }: { scenario: ScenarioStory; actions?: ReactNode }) {
    const isToday = scenario.daily_slot === new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Dhaka' });

    return <>
        <div className="pm-scenario-story-heading"><p className="pm-scenario-detail-kicker">{isToday ? "TODAY'S SCENARIO" : 'DAILY CHALLENGE'}</p>{actions}</div>
        <h1 className="pm-scenario-detail-title">{scenario.title}</h1>
        <div className="pm-scenario-detail-meta">
            <ScenarioPublicationMeta scenario={scenario} detail/>
            <div className="pm-scenario-editorial-meta">
                <span>By PMwaypoint Editorial</span>
                <span><Clock3 size={14} aria-hidden="true"/>4 min read</span>
                {scenario.ai_generated && <span>AI-generated educational scenario</span>}
            </div>
        </div>

        {scenario.topics?.length > 0 && <ul className="pm-scenario-detail-topics pm-course-detail-tags" aria-label="Scenario topics">{scenario.topics.map(topic => <li key={topic}><span>{topic}</span></li>)}</ul>}

        <ScenarioImage scenario={scenario} className="pm-scenario-detail-image" />

        <section className="pm-scenario-detail-section" aria-labelledby="scenario-situation-heading">
            <h2 id="scenario-situation-heading">The situation</h2>
            {scenario.situation.split(/\n\s*\n/).filter(Boolean).map((paragraph, index) => (
                <p key={index}>{paragraph}</p>
            ))}
        </section>

        <section className="pm-scenario-detail-section pm-scenario-detail-facts" aria-labelledby="scenario-facts-heading">
            <h2 id="scenario-facts-heading">What you know</h2>
            <ul>{scenario.known_facts.map((fact, index) => <li key={index}>{fact}</li>)}</ul>
        </section>

        <section className="pm-scenario-detail-decision" aria-labelledby="scenario-decision-heading">
            <h2 id="scenario-decision-heading"><MessageCircle size={22} aria-hidden="true" />Your decision</h2>
            <p>What would you do first, who would you involve, and how would you explain the trade-off?</p>
            <p className="pm-scenario-detail-decision-note">Several approaches may be reasonable. Explain your assumptions.</p>
        </section>
    </>;
}
