<?php

namespace App\Console\Commands;

use App\Domain\Translation\StaticDictionary;
use App\Domain\Translation\TranslationAi;
use Illuminate\Console\Command;

/** Developer step after changing website text: fills the committed dictionary. Never runs for a visitor. */
final class TranslateStaticText extends Command
{
    protected $signature = 'translation:static {locale=bn} {--limit= : Translate at most this many texts} {--dry-run : Only count what is missing}';

    protected $description = 'Translate fixed website text that is missing from the dictionary, through the central AI gateway';

    public function handle(StaticDictionary $dictionary, TranslationAi $ai): int
    {
        $locale = (string) $this->argument('locale');
        if ($locale === config('translation.source') || ! config("translation.locales.$locale")) {
            $this->error("Unknown language: $locale");

            return self::FAILURE;
        }
        $coverage = $dictionary->coverage($locale);
        $this->info("{$coverage['translated']} of {$coverage['total']} texts are translated.");
        if ($this->option('dry-run')) {
            return self::SUCCESS;
        }
        if ($problem = $ai->problem()) {
            $this->error(TranslationAi::describe($problem).' Open Admin > AI Management > Website translation.');

            return self::FAILURE;
        }
        $limit = $this->option('limit');
        $result = $dictionary->translateMissing($locale, $limit === null ? null : max(1, (int) $limit), fn (int $done, int $total) => $this->line("$done / $total"));
        $this->info("Translated {$result['translated']} texts.");
        foreach ($result['rejected'] as $text => $reason) {
            $this->warn('Still English: '.mb_strimwidth((string) $text, 0, 90, '…').' ('.$reason.')');
        }
        if ($result['stopped']) {
            $this->error($result['stopped']);
        }

        // Brand names and codes stay in English by design, so they do not fail a deployment.
        return $result['stopped'] ? self::FAILURE : self::SUCCESS;
    }
}
