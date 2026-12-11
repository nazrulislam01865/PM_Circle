<!doctype html><html lang="en"><body>
@include('mail.brand-logo')
<h1>PMwaypoint activity</h1>
@foreach ($items as $item)
<p>{{ $item['message'] }} <a href="{{ \App\Support\ApplicationPath::notificationUrl($item['url']) }}">View activity</a></p>
@endforeach
<p><a href="{{ route('account-settings.edit') }}">Manage notification preferences</a></p>
</body></html>
