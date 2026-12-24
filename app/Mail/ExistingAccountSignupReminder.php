<?php

namespace App\Mail;

use Illuminate\Mail\Mailable;
use Illuminate\Mail\Mailables\Content;
use Illuminate\Mail\Mailables\Envelope;

final class ExistingAccountSignupReminder extends Mailable
{
    public function envelope(): Envelope
    {
        return new Envelope(subject: 'Sign in to your existing PMwaypoint account');
    }

    public function content(): Content
    {
        return new Content(view: 'mail.existing-account-signup-reminder', text: 'mail.existing-account-signup-reminder-text');
    }
}
