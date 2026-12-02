<?php

namespace App\Domain\Community\Exceptions;

use RuntimeException;

/** A guarded counter update could not find a consistent projection row. */
final class EngagementProjectionMismatch extends RuntimeException {}
