<?php

use Illuminate\Support\Facades\DB;

/** Destructive test setup is permitted only on the explicitly isolated local database. */
function phase3AssertTestDatabase(): void
{
    if (! app()->environment('testing')) {
        throw new RuntimeException('Phase 3 validation requires APP_ENV=testing.');
    }
    $connection = DB::connection();
    if ($connection->getDriverName() === 'sqlite' && $connection->getDatabaseName() === ':memory:') {
        return;
    }
    if ($connection->getDriverName() !== 'pgsql') {
        throw new RuntimeException('Refusing to run on a non-test database.');
    }
    $identity = DB::selectOne('SELECT current_database() AS db, current_user AS role, inet_server_addr()::text AS host');
    if ($identity->db !== 'pmwaypoint_phase12_test' || $identity->role !== 'pmwaypoint_tester'
        || ! in_array($identity->host, [null, '127.0.0.1/32', '::1/128', '127.0.0.1', '::1'], true)) {
        throw new RuntimeException('Refusing to write: expected local pmwaypoint_phase12_test / pmwaypoint_tester.');
    }
}
