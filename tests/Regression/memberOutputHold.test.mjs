import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';

const read = file => readFileSync(new URL('../../'+file, import.meta.url), 'utf8');
test('period bucket charges settled measured output, and outstanding multi-stage holds, isolating member and window',()=>{
    // Admission and the grouped member dashboard now share a single SQL aggregate.
    const service=read('app/Domain/AI/Services/AiMemberPeriodLimits.php');
    const sql=service.match(/private const COUNTS = "([^"]+)";/)?.[1];
    assert.ok(sql,'Both quota admission and usage summary must retain the shared aggregate.');
    assert.match(service,/selectRaw\(self::COUNTS\)/);
    assert.match(service,/selectRaw\(\$legacyCourse\.' AS legacy_course, '\.self::COUNTS\)/);

    const db=new DatabaseSync(':memory:');
    try {
        db.exec('CREATE TABLE ai_requests(user_id INTEGER,created_at TEXT,status TEXT,feature_code TEXT,output_tokens INTEGER,max_output_tokens INTEGER,member_period_output_hold INTEGER)');
        const insert=db.prepare('INSERT INTO ai_requests VALUES(?,?,?,?,?,?,?)');
        const time='2027-01-01 03:24:00'; // Inside the Dhaka January window.
        for(const values of [[1,time,'provider_status_unknown','lesson_ai_assistant',99,900,1924],[1,time,'failed','lesson_ai_assistant',18,900,1924],[1,time,'completed','lesson_ai_assistant',510,900,1924],[1,time,'running','resume_extract',0,650,null],[2,time,'completed','lesson_ai_assistant',999,900,1924],[1,'2026-12-31 17:59:59','completed','lesson_ai_assistant',210,900,1924]])insert.run(...values);
        const result=db.prepare('SELECT '+sql+' FROM ai_requests WHERE user_id=? AND created_at>=? AND created_at<?').get(1,'2026-12-31 18:00:00','2027-01-31 18:00:00');
        assert.equal(result.replies,3);assert.equal(result.tokens,3102);
    } finally { db.close(); }
});
test('routed safety quote is checked before spending and covers an intervening PMP moderation change',()=>{
    const budget=read('app/Domain/AI/Services/AiBudgetService.php');
    const quote=budget.indexOf('$verifyMemberOutput($maxOutput)');
    assert.ok(quote>budget.indexOf('$maxOutput += 2 * max(') && quote<budget.indexOf('$this->reserveAmount('));
    const exec=read('app/Domain/AI/Services/AiExecutionService.php');
    assert.match(exec,/\$isPmpTutor && \$useExternalModeration && \$request->user_id !== null[\s\S]*?member_period_output_hold[\s\S]*?CONFIGURATION_CHANGED/);
    const gateway=read('app/Domain/AI/Services/AiGateway.php');
    assert.match(gateway,/AiMemberPeriodLimits::assertOutputFits\(\$periodTokenRoom, \$allOutputTokens\);[\s\S]*?member_period_output_hold[\s\S]*?\$this->credits->reserve/);
});
