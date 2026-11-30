@php($identity = \App\Support\Admin\SiteBranding::load())
<img src="{{ url($identity['logo_url']) }}" alt="{{ $identity['custom_logo'] ? $identity['name'] : '' }}" style="display:block;max-width:180px;max-height:44px;width:auto;height:auto;margin-bottom:8px;">
@if (! $identity['custom_logo'])
    <div style="font-size:20px;line-height:28px;font-weight:700;color:#075eb5;">{{ $identity['name'] }}</div>
    <div style="font-size:12px;line-height:16px;color:#4c5d74;">by ITQAN</div>
@endif
