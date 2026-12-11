PMwaypoint activity
@foreach ($items as $item)
{{ $item['message'] }}
{{ \App\Support\ApplicationPath::notificationUrl($item['url']) }}
@endforeach
Manage notification preferences: {{ route('account-settings.edit') }}
