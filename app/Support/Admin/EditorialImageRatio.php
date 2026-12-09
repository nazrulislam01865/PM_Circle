<?php

namespace App\Support\Admin;

/** A dimensionless aspect ratio, independent of image-provider pixel constraints. */
final class EditorialImageRatio
{
    public static function normalize(string $value): ?string
    {
        if (! preg_match('/^([1-9][0-9]{0,5}):([1-9][0-9]{0,5})$/D', $value, $matches)) {
            return null;
        }

        $width = (int) $matches[1];
        $height = (int) $matches[2];
        $a = $width;
        $b = $height;
        while ($b !== 0) {
            [$a, $b] = [$b, $a % $b];
        }

        return intdiv($width, $a).':'.intdiv($height, $a);
    }
}
