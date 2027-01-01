<!doctype html>
<html lang="en">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>Professional resume — {{ $fields['name'] ?? 'Your name' }}</title>
    @php
        $m = $metrics ?? \App\Domain\Identity\Services\ResumeLayout::metrics(null);
        $sidebarLayout = ($template['style'] ?? 'classic') === 'amber-sidebar';
        // The sidebar reaches the paper's edge; its columns carry the side margin instead.
        $pageSide = $sidebarLayout ? 0 : $m['side'];
        $lane = round($m['side'] * 5 / 12, 2);
    @endphp
    <style>
        /* Physical document typography mirrors the uploaded A4 template, independently of app controls. */
        {!! file_get_contents(resource_path('css/pm-design-tokens.css')) !!}
        :root { --gap: {{ $m['gap'] }}; --cv-font: var(--pm-cv-font); --cv-ink: var(--pm-cv-ink); --cv-muted: var(--pm-cv-muted); --cv-secondary: var(--pm-cv-secondary); }
        @page { size: A4; margin: {{ $m['top'] }}mm {{ $pageSide }}mm {{ $m['bottom'] }}mm; @bottom-left { padding-left: {{ $sidebarLayout ? $lane : 0 }}mm; content: '{{ now()->format("M, Y") }}'; font-size: 8pt; color: #777777; } @bottom-right { padding-right: {{ $sidebarLayout ? $lane : 0 }}mm; content: counter(page); font-size: 8pt; color: #777777; } }
        @if($sidebarLayout) @page { margin-top: 0; } @endif
        body { margin: 0; background: var(--canvas); color: var(--cv-ink); }
        .cv-toolbar { max-width: 210mm; margin: var(--s4) auto; padding-inline: var(--s3); box-sizing: border-box; }
        .cv-sheet { box-sizing: border-box; width: min(210mm, 100%); min-height: 297mm; margin: 0 auto var(--s4); padding: {{ $m['top'] }}mm {{ $pageSide }}mm {{ $m['bottom'] }}mm; background: var(--surface); font: 400 10pt/{{ $m['line'] }} var(--resume-font, var(--cv-font)); overflow-wrap: anywhere; }
        .cv-sheet, .cv-sheet * { box-sizing: border-box; }
        header { text-align: center; margin-bottom: calc(5mm * var(--gap)); }
        h1 { font-size: {{ $m['name'] }}pt; font-weight: normal; line-height: 1.15; margin: 0; }
        .headline { font-size: {{ $m['entry'] }}pt; font-weight: bold; font-style: italic; color: var(--cv-muted); }
        .role { font-weight: 600; color: var(--cv-secondary); }
        .location { font-style: italic; color: var(--cv-muted); }
        .contacts { font-size: 8pt; margin-top: calc(4mm * var(--gap)); }
        .contacts { overflow-wrap: anywhere; }
        .contacts .contact-separator { padding-inline: 2mm; color: var(--cv-muted); }
        h2 { display: flex; align-items: baseline; gap: 2mm; font-size: {{ $m['section'] }}pt; line-height: 1.25; margin: max(2mm, calc(4mm * var(--gap))) 0 calc(2mm * var(--gap)); break-after: avoid; }
        h2::after { content: ''; flex: 1; border-bottom: 1px solid var(--cv-ink); }
        .entry { break-inside: avoid; display: grid; grid-template-columns: minmax(0, 1fr) fit-content(36%); gap: 3mm; align-items: start; margin: max(1.05mm, calc(2.2mm * var(--gap))) 0 calc(1mm * var(--gap)); break-after: avoid; }
        .entry strong { display: block; font-size: {{ $m['entry'] }}pt; }
        .entry-main { min-width: 0; }
        .cv-pair { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); column-gap: 6mm; align-items: start; break-inside: avoid; }
        .cv-pair > * { min-width: 0; }
        .entry-side { min-width: 0; text-align: right; display: grid; justify-items: end; gap: .4mm; }
        .entry em { display: block; font-size: 8pt; }
        .subtitle { color: var(--cv-secondary); }
        .entry-side .subtitle { text-align: right; }
        p { margin: 0; white-space: pre-wrap; }
        ul { margin: 0 0 calc(1mm * var(--gap)); padding-left: 4mm; }
        li { break-inside: avoid; margin-bottom: calc(.4mm * var(--gap)); }
        table { width: 100%; border-collapse: collapse; table-layout: fixed; }
        td { padding: calc(.6mm * var(--gap)) 1mm calc(.6mm * var(--gap)) 0; vertical-align: top; overflow-wrap: anywhere; }
        tr { break-inside: avoid; }
        .cv-label { width: 25%; font-weight: bold; }
        .cv-year { width: 12%; }.cv-issuer { width: 20%; text-align: right; }
        button { font: var(--pm-guide-weight-control) var(--text-ui)/var(--line-ui) var(--font-ui); min-height: var(--control-touch); color: var(--surface); background: var(--blue); border: 0; border-radius: var(--radius-control); padding: var(--s2) var(--s4); cursor: pointer; }
        .entry:not(:has(.entry-side)) { grid-template-columns: minmax(0, 1fr); }
        .cv-sheet :is(h1, h2) { color: var(--resume-accent, var(--resume-default-accent, var(--cv-ink))); }
        .cv-sheet h2::after { border-color: currentColor; }
        .cv-sheet.resume-modern { --resume-default-accent:#183b63; }
        .cv-sheet.resume-modern header { text-align: left; border-top: 1.15mm solid var(--resume-accent, var(--resume-default-accent)); padding-top: 2.7mm; }
        .cv-sheet.resume-modern h1 { font-weight: bold; }
        .cv-sheet.resume-minimal h1 { font-weight: bold; }
        .cv-sheet.resume-minimal h2 { font-size: {{ $m['section'] * .85 }}pt; letter-spacing: .07em; text-transform: uppercase; }
        .cv-sheet.resume-minimal h2::after { display: none; }
        .cv-sheet.resume-amber-sidebar { padding:0; }
        .resume-amber-sidebar .cv-columns { display:table; width:100%; table-layout:fixed; }
        .resume-amber-sidebar .cv-column { display:table-cell; vertical-align:top; padding:1mm {{ $lane }}mm {{ $m['top'] + 1 }}mm; }
        .resume-amber-sidebar .cv-sidebar { width:33%; background:var(--resume-sidebar, #fcb11c); color:#161616; print-color-adjust:exact; -webkit-print-color-adjust:exact; }
        /* Repeats on every printed page, so the colour runs from edge to edge however short the column is. */
        .cv-sidebar-fill { display:none; }
        @media print { .cv-sidebar-fill { display:block; position:fixed; z-index:-1; left:0; top:0; width:33%; height:297mm; background:var(--resume-sidebar, #fcb11c); print-color-adjust:exact; -webkit-print-color-adjust:exact; } .cv-sheet.resume-amber-sidebar, .resume-amber-sidebar .cv-sidebar { background:transparent; } }
        /* A table header repeats too: it keeps the top margin on each page while the colour reaches the edge. */
        .resume-amber-sidebar .cv-page-top { display:table-header-group; break-inside:avoid; }
        .resume-amber-sidebar .cv-page-top > div { display:table-cell; width:67%; height:{{ $m['top'] }}mm; }
        .resume-amber-sidebar .cv-page-top > div:first-child { width:33%; background:var(--resume-sidebar, #fcb11c); print-color-adjust:exact; -webkit-print-color-adjust:exact; }
        .resume-amber-sidebar .cv-column-main { width:67%; }
        .resume-amber-sidebar header { text-align:left; }
        .resume-amber-sidebar h1 { font-weight:bold; }
        .resume-amber-sidebar h2 { font-size:{{ $m['section'] * .85 }}pt; text-transform:uppercase; }
        .resume-amber-sidebar .contacts span { display:block; }
        .resume-amber-sidebar .contacts .contact-separator { display:none; }
        .resume-amber-sidebar .cv-sidebar .entry { grid-template-columns:minmax(0,1fr); gap:1mm; }
        .resume-amber-sidebar .cv-sidebar .entry-side { justify-items:start; text-align:left; }
        .resume-amber-sidebar .cv-sidebar table td { display:block; width:auto; text-align:left; }
        @media print { .cv-toolbar { display: none; } body { margin: 0; background: white; } .cv-sheet { width: auto; min-height: 0; margin: 0; padding: 0; } }
    </style>
</head>
<body>
<div class="cv-toolbar"><button type="button" onclick="window.print()">Print / Save as PDF</button></div>
@php
    $design = $template['design'] ?? [];
    $font = match ($design['font'] ?? null) {
        'sans' => 'Arial, sans-serif',
        'serif' => 'Georgia, serif',
        default => null,
    };
@endphp
<main class="cv-sheet resume-{{ $template['style'] ?? 'classic' }}" style="{{ $font ? '--resume-font:'.$font.';' : '' }}{{ isset($design['accent']) ? '--resume-accent:'.$design['accent'].';' : '' }}{{ isset($design['sidebar']) ? '--resume-sidebar:'.$design['sidebar'].';' : '' }}">
@php($amber = ($template['style'] ?? 'classic') === 'amber-sidebar')
@php($titles = $sections ?? \App\Domain\Identity\Services\ResumeExport::SECTIONS)
@php($arrangement = $arrangement ?? \App\Domain\Identity\Services\ResumeLayout::arrange($fields, $document, array_keys($titles), null, $amber))
@php($sidebar = $arrangement['side'])
@if($amber)<div class="cv-sidebar-fill" aria-hidden="true"></div><div class="cv-columns"><div class="cv-page-top" aria-hidden="true"><div></div><div></div></div>@endif
@foreach($amber ? ['sidebar', 'main'] : ['single'] as $lane)
@if($amber)<div class="cv-column cv-{{ $lane === 'sidebar' ? 'sidebar' : 'column-main' }}">@endif
@if($lane !== 'main')
<header>
    <h1>{{ ($fields['name'] ?? '') ?: 'Your name' }}</h1>
    @foreach(\App\Domain\Identity\Services\ResumeExport::titleLines($fields, $document) as $line => $value)
        @if($value !== '')<div class="{{ strtolower($line) }}">{{ $value }}</div>@endif
    @endforeach
    <div class="contacts">@foreach(\App\Domain\Identity\Services\ResumeExport::contactValues($fields, $document) as $contact)@unless($loop->first)<span class="contact-separator" aria-hidden="true"> | </span>@endunless<span>{{ $contact }}</span>@endforeach</div>
</header>
@endif
@foreach($arrangement['order'] as $section)
    @continue($amber && (($lane === 'sidebar') !== in_array($section, $sidebar, true)))
    @if($section === 'summary')
        @if(!empty($fields['summary']))<h2>{{ $amber ? 'Resume Objective' : 'Personal Profile' }}</h2><p>{{ $fields['summary'] }}</p>@endif
        @continue
    @endif
    @php($title = $titles[$section])
    @php($rows = \App\Domain\Identity\Services\ResumeExport::rows($document, $section))
    @if(count($rows))
        <h2>{{ $title }}</h2>
        @if(in_array($section, ['skills', 'interests', 'languages'], true))
            <table>@foreach($rows as $row)<tr><td class="cv-label">{{ $row['title'] ?? '' }}</td><td>{{ $row['description'] ?? '' }}</td></tr>@endforeach</table>
        @elseif($section === 'achievements')
            <table>@foreach($rows as $row)<tr><td class="cv-year">{{ $row['period'] ?? '' }}</td><td>{{ $row['title'] ?? '' }}</td><td class="cv-issuer">{{ $row['subtitle'] ?? '' }}</td></tr>@endforeach</table>
        @else
            @php($paired = $lane !== 'sidebar' && \App\Domain\Identity\Services\ResumeLayout::pairsEntries($section, $rows))
            @foreach(array_chunk($rows, $paired ? 2 : 1) as $pair)
            @if($paired)<div class="cv-pair">@endif
            @foreach($pair as $row)
                @if($paired)<div>@endif
                @php($details = \App\Domain\Identity\Services\ResumeExport::details($row))
                <div class="entry" @if(!$details) style="break-after:auto" @endif>
                    <div class="entry-main">
                        <strong>{{ $row['title'] ?? '' }}</strong>
                        @if(!empty($row['subtitle']) || !empty($row['employment_type']))<div class="subtitle">{{ implode(' · ', array_filter([$row['subtitle'] ?? '', $row['employment_type'] ?? ''])) }}</div>@endif
                    </div>
                    @if(!empty($row['location']) || !empty($row['period']))
                        <div class="entry-side">
                            @if(!empty($row['location']))<em>{{ $row['location'] }}</em>@endif
                            @if(!empty($row['period']))<em>{{ $row['period'] }}</em>@endif
                        </div>
                    @endif
                </div>
                @if($details)
                <ul>@foreach($details as [$label, $line])<li>@if($label)<strong>{{ $label }}:</strong> @endif{{ $line }}</li>@endforeach</ul>
                @endif
                @if($paired)</div>@endif
            @endforeach
            @if($paired)</div>@endif
            @endforeach
        @endif
    @endif
@endforeach
@if($amber)</div>@endif
@endforeach
@if($amber)</div>@endif
</main>
</body>
</html>
