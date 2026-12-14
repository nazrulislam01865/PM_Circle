<!doctype html><html lang="en"><head><meta charset="utf-8"><title>PMwaypoint AI Insights Weekly</title></head><body>
<h1>PMwaypoint AI Insights Weekly</h1><p>Published news, trends and career insights from the past week.</p>
@foreach($articles as $article)
<h2><a href="{{ $article['url'] }}">{{ $article['title'] }}</a></h2><p>{{ $article['summary'] }}</p>
@endforeach
<p>Verify important information using the original sources listed in each article.</p><p><a href="{{ $manageUrl }}">Manage your subscription or unsubscribe</a> (sign in to your account).</p>
</body></html>
