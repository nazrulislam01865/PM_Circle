New verified PMwaypoint support message
From: {{ $details['name'] }} ({{ $details['email'] }})
Topic: {{ $details['topic'] }}
Subject: {{ $details['subject'] }}

{{ $details['message'] }}
@if ($details['hasAttachment'] ?? false)

Attachment: open Admin > Support requests to download it.
@endif
