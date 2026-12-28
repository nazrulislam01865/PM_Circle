<!doctype html><html lang="en"><head><meta charset="utf-8"></head><body style="font-family:Arial,sans-serif;color:#172842;line-height:1.6;padding:24px">
@include('mail.brand-logo')
<h1 style="font-size:22px">New verified PMwaypoint support message</h1>
<p><strong>From:</strong> {{ $details['name'] }} ({{ $details['email'] }})</p>
<p><strong>Topic:</strong> {{ $details['topic'] }}</p>
<p><strong>Subject:</strong> {{ $details['subject'] }}</p>
<p><strong>Message:</strong></p>
<pre style="font:inherit;white-space:pre-wrap;overflow-wrap:anywhere">{{ $details['message'] }}</pre>
@if ($details['hasAttachment'] ?? false)
<p><strong>Attachment:</strong> open Admin &gt; Support requests to download it.</p>
@endif
</body></html>
