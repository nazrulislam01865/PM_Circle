<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Builder;
use App\Domain\Billing\Queries\MembershipCatalog;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class PlanPrice extends Model
{
    protected $fillable = ['plan_id', 'months', 'amount_minor', 'currency', 'version', 'active'];
    public function scopeLatestVersion(Builder $query): Builder
    {
        MembershipCatalog::latestVersions($query->getQuery());
        return $query;
    }

    public function plan(): BelongsTo { return $this->belongsTo(Plan::class); }
}
