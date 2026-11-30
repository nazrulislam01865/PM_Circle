<!doctype html><html lang="en"><head><meta charset="utf-8"></head><body style="font-family:Arial,sans-serif;color:#172842;line-height:1.6;padding:24px">
@include('mail.brand-logo')
<h1 style="font-size:22px">Confirm your support message</h1>
<p>Someone entered your email address in the PMWaypoint contact form. Please confirm that you want to send the message.</p>
<p><a href="{{ $verificationUrl }}" style="display:inline-block;padding:12px 18px;background:#075eb5;color:white;text-decoration:none;border-radius:8px">Verify email and send message</a></p>
<p>This link expires in {{ $expiresInMinutes }} minutes. If you didn't request this, ignore this email; the message will not be sent.</p>
</body></html>
