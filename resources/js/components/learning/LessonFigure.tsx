import type { ReactNode } from 'react';
import { figureAt } from './richFigures';
import '@/../css/pm-lesson-figures.css';

/** Draws one table, chart, process or statistic from its saved lines. `inline` renders bold, links and similar marks. */
export function LessonFigure({ source, inline }: { source: string; inline: (text: string) => ReactNode }) {
    const figure = figureAt(source.split('\n'), 0);
    if (!figure || figure.kind === 'picture') return null;
    if (figure.kind === 'table') {
        return (
            <div className="pm-figure pm-figure-table" role="region" aria-label="Table" tabIndex={0}>
                <table>
                    <thead><tr>{figure.head.map((cell, i) => <th key={i} scope="col">{inline(cell)}</th>)}</tr></thead>
                    <tbody>{figure.rows.map((row, i) => <tr key={i}>{row.map((cell, j) => j === 0 ? <th key={j} scope="row">{inline(cell)}</th> : <td key={j}>{inline(cell)}</td>)}</tr>)}</tbody>
                </table>
            </div>
        );
    }
    if (figure.kind === 'stat') {
        return (
            <figure className="pm-figure pm-figure-stat">
                <strong>{figure.value}</strong>
                <figcaption>{inline(figure.label)}{figure.source && <small>Source: {inline(figure.source)}</small>}</figcaption>
            </figure>
        );
    }
    if (figure.kind === 'flow') {
        return (
            <figure className="pm-figure">
                {figure.title && <figcaption>{inline(figure.title)}</figcaption>}
                <ol className="pm-figure-flow">{figure.steps.map((step, i) => <li key={i}><span aria-hidden="true">{i + 1}</span><b>{inline(step)}</b></li>)}</ol>
            </figure>
        );
    }
    return (
        <figure className="pm-figure">
            {figure.title && <figcaption>{inline(figure.title)}</figcaption>}
            <ul className="pm-figure-chart">
                {figure.bars.map((bar, i) => (
                    <li key={i}>
                        <span>{bar.label}</span>
                        <span className="pm-figure-track" aria-hidden="true"><i style={{ width: `${bar.share}%` }} /></span>
                        <b>{bar.value}</b>
                    </li>
                ))}
            </ul>
        </figure>
    );
}
