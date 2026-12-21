<?php

namespace App\Domain\Events;

use App\Models\HomePageContent;

final class EventPageContent
{
    public const SECTION_COPY = [
        'ad_heading' => 'Company advertisements',
        'listing_heading' => 'Upcoming events',
        'create_label' => 'Create event',
        'search_placeholder' => 'Search by title or topic',
        'empty_heading' => 'No matching events',
        'empty_description' => 'Try a different title, topic or event format.',
        'detail_about' => 'About the event',
        'detail_agenda' => 'Agenda',
        'detail_speakers' => 'Speakers',
        'detail_location' => 'Event location',
        'detail_related' => 'Related events',
        'detail_discussion' => 'Public discussion',
        'detail_registration' => 'Register for this event',
    ];

    public static function defaults(): array
    {
        return [
            ...self::SECTION_COPY,
            'title' => 'Community Events',
            'description' => 'Browse upcoming study sessions, workshops and discussions. Join member events or register as a guest for events marked Open to everyone.',
            'host_title' => 'Host an event or advertise with PMwaypoint',
            'host_description' => 'Contact PMwaypoint to arrange a company event or promote your products or services in the banner.',
            'host_visible' => true,
            'host_action' => 'Contact PMwaypoint',
            'advertisements' => [],
        ];
    }

    public static function load(): array
    {
        return array_replace(self::defaults(), HomePageContent::query()->where('key', 'events')->first()?->content ?? []);
    }
}
