import { useEffect, useRef, type ReactNode } from 'react';

/** Shared prototype transcript. The transport, billing and message context remain feature-owned. */
export function AiChatTranscript({ children, label, visible = true, scrollKey }: {
    children: ReactNode; label: string; visible?: boolean; scrollKey: string;
}) {
    const transcript = useRef<HTMLDivElement>(null);
    useEffect(() => {
        if (visible && transcript.current) transcript.current.scrollTop = transcript.current.scrollHeight;
    }, [visible, scrollKey]);
    return <div ref={transcript} className="pm-ai-chat-transcript" role="log" aria-label={label} aria-live="polite" aria-relevant="additions text">{children}</div>;
}

export function AiChatMessage({ role, children, typing = false, actions }: {
    role: 'user' | 'assistant'; children?: ReactNode; typing?: boolean; actions?: ReactNode;
}) {
    return <div className={`pm-ai-chat-row is-${role}`}>
        {role === 'assistant' && <span className="pm-ai-chat-icon" aria-hidden="true">✦</span>}
        <div className="pm-ai-chat-message-content">
            <div className={`pm-ai-chat-bubble${typing ? ' is-typing' : ''}`}>
                {typing ? <><span className="sr-only" role="status">AI is typing</span>{[0, 1, 2].map(index => <span key={index} className="pm-ai-chat-dot" aria-hidden="true"/>)}</> : children}
            </div>
            {actions}
        </div>
    </div>;
}
