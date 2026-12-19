import type { Stage } from './types';

export function StageList({
    stages,
    estimated = false,
}: {
    stages: Stage[];
    estimated?: boolean;
}) {
    return (
        <ol className="nl-stages">
            {stages.map((stage, index) => (
                <li key={index}>
                    <strong>{stage.name}</strong>
                    {stage.tokens !== null && (
                        <span className="nl-mono">
                            {estimated && '~'}
                            {stage.tokens.toLocaleString()}{' '}
                            {estimated ? 'estimated' : 'tokens'}
                        </span>
                    )}
                    <p>{stage.detail}</p>
                </li>
            ))}
        </ol>
    );
}
