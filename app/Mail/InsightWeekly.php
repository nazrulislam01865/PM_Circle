<?php

namespace App\Mail;

use Illuminate\Mail\Mailable;
use Illuminate\Mail\Mailables\Content;
use Illuminate\Mail\Mailables\Envelope;

final class InsightWeekly extends Mailable
{
    public function __construct(public readonly array $articles, public readonly string $manageUrl) {}
    public function envelope(): Envelope { return new Envelope(subject: 'PMwaypoint AI Insights Weekly'); }
    public function content(): Content { return new Content(view: 'mail.insights-weekly'); }
}
