/**
 * Configuration field metadata extracted from PMwaypoint Insights Prototype V2.
 * Every field's type, default value, options, and constraints.
 */

export type Opt = string | { label: string; desc: string };
export type FieldMeta = {
    type: 'select' | 'radio' | 'multi' | 'toggle' | 'number' | 'range' | 'dimensions' | 'text' | 'area' | 'locked' | 'list' | 'weights' | 'action' | 'special' | 'roles' | 'reviewChecklist' | 'taskCaps' | 'performance' | 'pricing';
    value: unknown;
    options: Opt[];
    min?: number; max?: number; step?: number;
    required?: boolean; minlength?: number; maxlength?: number;
    description?: string; reason?: string; method?: string;
    future?: boolean; futureOptions?: string[];
    requiredItems?: string[];
    itemType?: string;
    placeholder?: string;
};

export const choiceLabel = (o: Opt): string => typeof o === 'string' ? o : o.label;

const opt = (label: string, desc: string): { label: string; desc: string } => ({ label, desc });

export const AUDIENCES = ['University students & fresh graduates','Job seekers','Early-career professionals','Experienced professionals','Project/Product Managers & Business Analysts','Software & technology professionals','Business leaders & executives','Other industry professionals'];
export const SOURCE_CLASSES = ['Official non-political statistics','Professional associations','Bangladesh and international news','Academic and university research','Independent industry reports','Official company announcements','Aggregate job market data','Attributed expert publications'];
export const BLOCKS = ['Paragraphs','Headings 2–3','Bold & italic','Lists','Semantic links','Tables','Fact highlights','Attributed quotes','Charts','Callouts','Inline media'];
export const TASK_NAMES = ['Research','Evidence extraction','Article writing','Independent fact check','Image generation'];
export const TOPICS_SEED = ['Jobs & Employment','AI & Automation','Project & Program Management','Product Management','Business Analysis','Software, IT & Technology','Career & Professional Skills','Leadership & Management','Business & Industry','Future of Work','Other Professions'];
export const TYPES_SEED: [string, string, number, number][] = [['News','News & trends',300,450],['Industry analysis','News & trends',400,650],['Career & employment trends','Either',350,600],['Research-based article','Either',400,650],['Technology & AI updates','News & trends',300,500],['Career guidance','Career & learning',350,600],['Skills & learning recommendations','Career & learning',300,600],['Professional success stories/case studies','Career & learning',400,700],['Educational explainer','Career & learning',350,650],['Attributed expert opinion','Either',350,600]];
export const TAGS_SEED = ['Bangladesh','Global','South Asia','Employment','Hiring Trends','Salary Trends','Project Management','Agile','Product Management','Business Analysis','AI','Automation','Software Engineering','Cloud Computing','Cybersecurity','Data','Career Growth','Professional Skills','Leadership','Continuous Learning','Certification','Entrepreneurship','Future of Work','Research','Industry Trends'];
export const REVIEW_CHECKS = ['Subject is eligible','Headline and summary supported','Claims, numbers and quotes verified','Source independence and context sufficient','Originality and readability reviewed','Media rights, alt text and disclosure checked','Access and publication version correct'];
export const TEST_FIXTURES_SEED = ['Eligible primary-source story','Prohibited government policy story','Unsupported quote','Duplicate report','Missing evidence','Premium entitlement','Provider timeout','Budget hard ceiling'];

const C = 'Custom';

const imageStyles: Opt[] = [
    opt('AI Recommended','Choose based on the story'),
    opt('Photorealistic','Realistic photography with natural details'),
    opt('Editorial Photography','Magazine-style imagery; do not imply documentary evidence'),
    opt('Corporate Conceptual','Business-focused conceptual visual'),
    opt('Cinematic','Dramatic composition and lighting'),
    opt('Editorial Illustration','Illustrated visuals for articles'),
    opt('Minimalist','Simple restrained visual'),
    opt('Infographic','Evidence-based information and statistics'),
    opt('3D Render','Three-dimensional conceptual imagery'),
    opt('Abstract','Symbolic non-literal visual'),
    opt('Technical Diagram','Process or architecture illustration'),
    opt('Mixed Media','Photography, illustration and graphics'),
    opt(C,'Define custom image instructions'),
];

export const M: Record<string, FieldMeta> = {};

const meta = (key: string, type: FieldMeta['type'], value: unknown, options: Opt[] = [], extra: Partial<FieldMeta> = {}) => { M[key] = { type, value, options, ...extra } as FieldMeta; };
const dropdown = (key: string, value: string, options: Opt[], extra: Partial<FieldMeta> = {}) => meta(key, 'select', value, options, extra);
const multi = (key: string, value: string[], options: Opt[], extra: Partial<FieldMeta> = {}) => meta(key, 'multi', value, options, extra);
const toggle = (key: string, value = true, extra: Partial<FieldMeta> = {}) => meta(key, 'toggle', value, [], extra);
const number = (key: string, value: number | string, min: number, max: number, extra: Partial<FieldMeta> = {}) => meta(key, 'number', value, [], { min, max, ...extra });
const range = (key: string, value: number[], min: number, max: number) => meta(key, 'range', value, [], { min, max });
const text = (key: string, value = '', extra: Partial<FieldMeta> = {}) => meta(key, 'text', value, [], extra);
const area = (key: string, value = '', extra: Partial<FieldMeta> = {}) => meta(key, 'area', value, [], extra);
const lock = (key: string, value: string, reason: string) => meta(key, 'locked', value, [], { reason });
const list = (key: string, value: string[] = [], extra: Partial<FieldMeta> = {}) => meta(key, 'list', value, [], extra);
const weights = (key: string, labels: string[], value: number[]) => meta(key, 'weights', value, labels);
const action = (key: string, value: string, method: string) => meta(key, 'action', value, [], { method });

// ── Section 1: Editorial Profile ──
text('profile.name', 'PMwaypoint Insights', { required: true, minlength: 2, maxlength: 80, description: 'Recommended: PMwaypoint Insights. Required 2–80 chars; use existing brand identity.' });
area('profile.mission', 'Keep students, job seekers and professionals informed about meaningful industry developments, employment trends, technology, skills and career opportunities. Help readers in Bangladesh and around the world learn continuously, understand change and make better professional decisions through credible, useful and easy-to-read editorial content.', { required: true, maxlength: 2000, description: 'Required, up to 2,000 chars; does not replace base policy.' });
multi('profile.audiences', AUDIENCES, [...AUDIENCES, C], { required: true, description: 'Recommended: 8 selected. At least one; groups below.' });
dropdown('profile.geo', 'Bangladesh-first, global coverage', ['Bangladesh-first, global coverage','Bangladesh only','South Asia first, global coverage','Global first','Selected markets', C]);
dropdown('profile.language', 'Simple professional English', ['Simple professional English','Standard professional English','British English','American English','Bangla','Bilingual Bangla and English', C], { futureOptions: ['Bangla','Bilingual Bangla and English'] });
dropdown('profile.tone', 'AI-selected by article type', ['AI-selected by article type','Neutral journalistic','Conversational professional','Analytical','Educational / explanatory','Formal editorial','Thought leadership', C]);
lock('profile.portfolio', '50% News & trends / 50% Career & learning', 'Confirmed product-owner policy; changing the portfolio target requires a policy revision.');
number('profile.balanceDays', 30, 7, 90);
list('profile.extraExclusions', [], { placeholder: 'Additional excluded subject' });
dropdown('profile.sensitive', 'Enhanced evidence + editorial hold', ['Enhanced evidence + editorial hold','Exclude otherwise eligible sensitive stories']);
dropdown('profile.jobCoverage', 'Aggregate market trends only', ['Aggregate market trends only','Aggregate trends and skills demand','Exclude employment coverage']);
toggle('profile.recommendations', true, { description: 'Separate clearly labeled related learning; genuine relevance only; use verified catalog links.' });
toggle('profile.policyAcknowledged', false, { required: true, description: 'Recommended: Disabled. I acknowledge the fixed editorial policies.' });

// ── Section 2: Topics & Article Types ──
meta('topics.items', 'special', null);
meta('types.items', 'special', null);
meta('types.minWords', 'special', null);
multi('topics.audienceFocus', [], [...AUDIENCES, C]);
list('topics.tags', TAGS_SEED);
range('topics.tagTarget', [3, 5], 0, 10);
number('topics.cooldownDays', 3, 0, 30);
dropdown('topics.rotation', 'Balance and relevance', ['Balance and relevance','Prioritize underrepresented topics','Timeliness first within eligible stories','Editorial priority list', C]);
dropdown('types.lengthDeviation', 'Require editor justification', ['Require editor justification','Require revision to target','Allow shorter/longer with explicit exception']);
dropdown('types.selection', 'AI chooses; editor may override', ['AI chooses; editor may override','Editor chooses for manual assignments','Prefer specified article type']);

// ── Section 3: Research & Evidence ──
dropdown('research.discoveryMode', 'Open independent web discovery', ['Open independent web discovery','Open web + approved editorial leads','Research from supplied references (manual only)'], { description: 'Automatic discovery must still explore sources independently; no publisher whitelist.' });
multi('research.sourceClasses', SOURCE_CLASSES, [...SOURCE_CLASSES, C], { required: true });
number('research.candidateTarget', 5, 2, 20);
number('research.publisherExploreTarget', 3, 2, 10);
number('research.maxCalls', 8, 1, 30);
number('research.dailyLimit', 20, 1, 100);
number('research.alternativePasses', 3, 1, 5);
number('research.publisherCooldown', 2, 0, 30);
number('research.originalityLookback', 90, 7, 365);
number('research.similarityThreshold', 80, 50, 100);
weights('research.candidateWeights', ['Evidence credibility','Professional relevance','Timeliness / usefulness','Originality','Diversity'], [30, 25, 20, 15, 10]);
dropdown('research.failureAction', 'Try alternate eligible story, then defer', ['Try alternate eligible story, then defer','Defer immediately and alert editor','Return options for editor decision']);
number('research.cacheTTL', 24, 0, 72);
number('evidence.newsDays', 7, 1, 30);
number('evidence.trendDays', 90, 7, 365);
dropdown('evidence.researchCurrent', 'Latest applicable edition', ['Latest applicable edition','Latest edition plus comparison with earlier editions','Latest peer-reviewed evidence where appropriate']);
toggle('evidence.evergreen', true);
dropdown('evidence.opinion', 'Attributed and current where meaningful', ['Attributed and current where meaningful','Attribution + independently checked factual claims','Exclude expert opinion']);
dropdown('evidence.background', 'Allow older context when justified', ['Allow older context when justified','Prefer last 12 months','Require editorial exception for older sources']);
dropdown('evidence.primaryException', 'Allow primary source for its own verified finding', ['Allow primary source for its own verified finding','Require corroboration for every material finding']);
dropdown('evidence.broadClaims', 'Independent corroboration required', ['Independent corroboration required','Require at least two independent corroborating sources','Require enhanced editorial review plus corroboration']);
dropdown('evidence.conflicts', 'Reconcile or hold', ['Reconcile or hold','Seek third independent source then hold if unresolved','Escalate immediately to editor']);
lock('evidence.publicTraceability', 'Retrievable verified public evidence', 'Publication must retain inspectable evidence and verified references.');
dropdown('evidence.unreachable', 'Alternative accessible source or defer', ['Alternative accessible source or defer','Defer and notify editor','Ask editor to supply accessible evidence']);
dropdown('evidence.storageRetention', 'Not configured', ['Not configured','30 days','90 days','180 days','365 days', C], { future: true });
// Additional fields for section 3
dropdown('research.depth', 'Standard', ['Quick (narrow eligible topic)','Standard','Deep (multiple angles)','Comprehensive (editor-led)', C]);
dropdown('research.verification', 'Claim-by-claim + source verification', ['Claim-by-claim + source verification','Enhanced numerical and quote cross-check','Primary document + independent corroboration','Editorial escalation on uncertainty']);
area('research.discoveryPrompt', '', { maxlength: 12000 });
area('research.evidencePrompt', '', { maxlength: 12000 });

// ── Section 4: AI Connections & Budgets ──
['providers[].label','providers[].adapter','providers[].endpoint','providers[].credentialRef','providers[].enabled','providers[].capabilities','providers[].test','route[].maxOutputTokens','route[].timeoutSec','route[].fallback','route[].generationParameters','route[].modelStatus'].forEach(k => meta(k, 'special', null));
dropdown('budget.currency', 'USD', ['USD','BDT','EUR','GBP','CAD','AUD','SGD']);
['budget.perRun','budget.perDay','budget.perMonth'].forEach(k => number(k, '', 0.01, 1000000, { step: 0.01, required: true }));
meta('budget.taskCaps', 'taskCaps', {}, []);
number('budget.warningPct', 80, 50, 99);
meta('budget.pricing', 'pricing', [], [], { future: true });
lock('budget.estimateDisplay', 'Estimate before paid actions; actual after reconciliation', 'Cost transparency is mandatory.');
number('run.concurrency', 1, 1, 10);
number('run.retryAttempts', 3, 1, 10);
number('run.retryDelay', 30, 5, 300);
number('run.repairPasses', 2, 0, 3);
dropdown('run.budgetExceeded', 'Pause and defer', ['Pause and defer','Pause and notify administrator','Stop assignment and preserve evidence']);
// Additional fields for section 4
dropdown('run.backoff', 'Exponential with jitter', ['Exponential with jitter','Fixed interval with jitter','Linear with jitter']);
dropdown('run.fallbackPolicy', 'Try configured equivalent fallback', ['Try configured equivalent fallback','Retry primary only','Escalate to operator']);
multi('run.transientErrors', ['Rate limit','Timeout','Temporary provider outage'], ['Rate limit','Timeout','Temporary provider outage','Transient network failure','Provider service unavailable']);

// ── Section 5: Writing & Presentation ──
range('writing.headlineTarget', [8, 16], 2, 40);
range('writing.summaryTarget', [25, 45], 10, 100);
lock('writing.bodyLength', 'Article-type word ranges from Topics & Article Types', 'Single source of truth: change each article type\'s word range in step 2.');
dropdown('writing.readability', 'Simple professional English', ['Simple professional English','Conversational and easy to read','Standard professional','Academic-informed, plain language','Executive brief', C]);
dropdown('writing.headings', 'AI selects when useful', ['AI selects when useful','Prefer descriptive headings','Short articles: no headings unless needed','Require logical section headings', C]);
multi('writing.blocks', BLOCKS, BLOCKS, { requiredItems: ['Paragraphs','Semantic links'], description: 'Inline media is not configured: the AI cannot emit image blocks until an approved inline-media asset pipeline exists.' });
dropdown('writing.emphasis', 'Selective', ['Selective','Minimal','Bold key facts and terms','Emphasis for key numbers only', C]);
dropdown('writing.tablePreference', 'Auto when useful', ['Auto when useful','Prefer tables for comparable data','Text-first; tables only when essential','Disable optional tables']);
dropdown('writing.quotePreference', 'Auto, verified only', ['Auto, verified only','Prefer verified expert quotes when material','Avoid optional quotes','Exclude direct quotations']);
dropdown('writing.chartPreference', 'Auto, verified structured data only', ['Auto, verified structured data only','Prefer charts for trends and comparisons','Tables first','Disable optional charts']);
dropdown('writing.calloutPreference', 'Auto when useful', ['Auto when useful','Highlight key facts','Highlight limitations and context','Avoid optional callouts']);
dropdown('writing.takeaway', 'Auto / optional', ['Auto / optional','Prefer practical takeaway when relevant','Prefer clear closing synthesis','No dedicated takeaway section']);
dropdown('writing.inlineCitations', 'Meaningful clickable anchor text', ['Meaningful clickable anchor text','Clickable publisher attribution','Clickable parenthetical author/date'], { description: 'Every material factual claim must remain mapped to verified evidence.' });
dropdown('writing.sourceList', 'Consolidated unique clickable source titles', ['Consolidated unique clickable source titles','Grouped by source class','Ordered by first appearance','Ordered by publication date']);
number('writing.readingSpeed', 160, 80, 300);
lock('writing.relatedLearning', 'Inherits Editorial Profile', 'Configure related learning in step 1.');
lock('writing.disclosure', 'Actual AI assistance and editorial review status', 'Disclosures must reflect what actually happened.');
area('writing.editorialInstructions', '', { maxlength: 12000 });
// Additional fields for section 5
dropdown('writing.structure', 'AI selects appropriate structure', ['AI selects appropriate structure','Inverted pyramid (news)','Context → evidence → analysis','Problem → practical guidance','Question and answer (explainers)','Case study narrative', C]);
dropdown('writing.style', 'Natural editorial', ['Natural editorial','News report','Magazine feature','Evidence-led analysis','How-to guide','Concise executive briefing','Narrative case study', C]);
dropdown('writing.typography', 'System sans-serif', ['System sans-serif','Inter-style sans-serif','Humanist sans-serif','Serif editorial','High-readability serif', C]);
number('writing.fontSize', 17, 16, 22);
multi('writing.chartTypes', ['Bar','Line','Table'], ['Bar','Horizontal bar','Line','Area','Scatter','Pie / donut (part-to-whole only)','Table','Stat highlight','Timeline','Process diagram', C]);

// ── Section 6: Quality & Approval ──
lock('quality.gates', 'Scope, factual accuracy, source integrity, originality, schema, rights, media, access and security', 'Hard validation gates cannot be overridden by a high quality score.');
lock('quality.independentCheck', 'Independent evidence-checking invocation required', 'Writer self-evaluation is not sufficient for approval.');
weights('quality.rubric', ['Accuracy','Source & attribution','Readability','Relevance','Originality','Fairness & context','Presentation'], [30, 20, 15, 10, 10, 10, 5]);
number('quality.reviewReadyScore', 85, 0, 100);
lock('quality.manualApproval', 'Explicit human approval for exact release version', 'Approved master context forbids autonomous AI publication.');
meta('quality.approvalRoles', 'roles', { Author: ['Author'], Editor: ['Editor'], Publisher: ['Publisher'], Administrator: ['Admin'] });
toggle('quality.makerChecker', false);
dropdown('quality.sensitiveHold', 'Enhanced review required', ['Enhanced review required','Two-person review for sensitive stories','Exclude sensitive but otherwise eligible stories']);
dropdown('quality.softOverride', 'Reason + authorized editor', ['Reason + authorized editor','Require second reviewer','Disallow soft exceptions']);
lock('quality.repairPasses', 'Inherits AI Connections & Budgets', 'Edit retry and repair limits in step 4.');
lock('quality.correctionNote', 'Required for material public correction', 'Preserve reader trust and correction audit trail.');
meta('quality.reviewChecklist', 'reviewChecklist', [], []);
lock('quality.disclosurePolicy', 'Actual AI roles and human status', 'Cannot represent simulated or AI-only review as actual human approval.');
// Additional fields for section 6
dropdown('quality.workflow', 'Single authorized editor + separate release permission', ['Single authorized editor + separate release permission','Author → editor → publisher','Author → fact checker → editor → publisher','Two independent editors → publisher']);
area('quality.factPrompt', '', { maxlength: 12000 });
area('quality.reviewPrompt', '', { maxlength: 12000 });

// ── Section 7: Images & Media ──
meta('media.coverMode', 'radio', 'AI-generated', ['AI-generated','Manual upload','AI-generated with manual replacement','Manual artwork only']);
lock('media.imageRoute', 'Inherits image-generation route in step 4', 'Select the provider and model on the AI route.');
dropdown('media.coverAspect', '16:9', ['16:9','16:10','4:3','3:2','1:1','4:5','9:16', C]);
meta('media.deliveryDimensions', 'dimensions', [1280, 720], [], { min: 320, max: 4096 });
lock('media.nativeSize', 'Model-dependent native dimensions; untested', 'Provider capabilities and actual output sizes must be checked.');
dropdown('media.style', 'AI Recommended', imageStyles);
toggle('media.inlineEnabled', true, { future: true, description: 'Not configured: inline media generation is unavailable, so the AI cannot emit image blocks. This setting is stored for future use and currently has no effect.' });
number('media.inlineMax', 2, 0, 5, { future: true, description: 'Not configured: maximum inline visuals will apply only when inline media generation is implemented.' });
dropdown('media.coverFailure', 'Hold', ['Hold','Manual upload','Editor may approve coverless']);
dropdown('media.coverTiming', 'After core content passes checks', ['After core content passes checks','After draft passes human review','On explicit editor request']);
number('media.visualHistoryDays', 30, 0, 90);
multi('media.fileTypes', ['JPG','PNG','WebP'], ['JPG','PNG','WebP'], { required: true });
number('media.maxUploadMB', 10, 1, 25);
dropdown('media.captionAlt', 'Alt required; caption where useful', ['Alt required; caption where useful','Alt and caption required','Alt and source credit required']);
lock('media.disclosure', 'AI-generated editorial illustration; actual provenance', 'Generated imagery must be identified.');
area('media.prompt', '', { maxlength: 12000 });
// Additional fields for section 7
dropdown('media.composition', 'AI Recommended', ['AI Recommended','Centered subject','Rule of thirds','Wide environmental scene','Close-up detail','Asymmetric editorial','Negative space for title','Split comparison','Flat lay', C]);
dropdown('media.palette', 'AI Recommended', ['AI Recommended','PMwaypoint blue and neutral','Cool tones','Warm tones','Neutral / muted','Monochrome','High contrast','Pastel','Earth tones', C]);
dropdown('media.background', 'AI Recommended', ['AI Recommended','Realistic environment','Soft-focus environment','Solid neutral','Gradient','Transparent (requires supported output)','Abstract texture','Dark studio','Light studio', C], { futureOptions: ['Transparent (requires supported output)'] });
dropdown('media.icons', 'Only when useful', ['Only when useful','No icons','Minimal line icons','Simple filled icons','Diagram-specific icons', C]);
dropdown('media.text', 'No text unless essential', ['No text unless essential','No embedded text','Short headline overlay (renderer)','Labels only (verified diagram)', C]);
dropdown('media.overlayFont', 'System sans-serif', ['System sans-serif','Inter-style sans-serif','Serif editorial','Bold condensed','Humanist sans-serif', C]);
dropdown('media.dataVisual', 'Renderer charts from verified data', ['Renderer charts from verified data','Accessible comparison table','Diagram or timeline using verified labels','No infographic']);

// ── Section 8: Publishing & Access ──
lock('publishing.approvalMode', 'Human editorial approval required', 'Mandatory release safeguard; no automatic approval or publication bypass.');
toggle('publishing.enabled', false, { description: 'Enable new scheduled preparation after approved activation' });
meta('publishing.frequency', 'radio', 'Daily', ['Daily','Weekly','Weekdays','Manual only']);
multi('publishing.days', ['Mon','Tue','Wed','Thu','Fri','Sat','Sun'], ['Mon','Tue','Wed','Thu','Fri','Sat','Sun'], { required: true });
number('publishing.volume', 1, 1, 10);
list('publishing.times', ['10:00'], { itemType: 'time' });
dropdown('publishing.timezone', 'Asia/Dhaka', ['Asia/Dhaka','UTC','Asia/Kolkata','Asia/Singapore','Asia/Shanghai','Europe/London','America/New_York','America/Toronto','America/Los_Angeles', C]);
number('publishing.leadHours', 12, 0, 48);
dropdown('publishing.lateApproval', 'Hold for manual reschedule', ['Hold for manual reschedule','Move to next eligible future slot after approval','Notify publisher to release manually']);
dropdown('publishing.missedSlots', 'Skip with reason', ['Skip with reason','Hold for manual action','Retry generation in next eligible future slot']);
toggle('publishing.manual', true, { description: 'Allow manual assignment creation and manual release by authorized roles' });
toggle('publishing.autoReleaseApproved', true);
lock('publishing.nextSlot', 'Computed from active schedule and timezone', 'Read-only derived calendar preview; draft schedule is not running.');
dropdown('access.default', 'Public', ['Public','Premium']);
list('access.premiumEntitlements', [], { placeholder: 'Existing eligible plan ID', future: true });
dropdown('access.previewMode', 'Approved title + summary', ['Approved title + summary','Approved excerpt','Title and cover only']);
lock('access.previewFields', 'Derived safe allowlist from preview mode', 'Server-side entitlement enforcement required.');
dropdown('feed.ranking', 'Latest approved publication', ['Latest approved publication','Featured editorial item then latest','Latest within selected family','Most useful approved articles (future)'], { futureOptions: ['Most useful approved articles (future)'] });
multi('feed.filters', ['Topic','Type','Family','Geography','Search'], ['Topic','Type','Family','Geography','Search','Access level','Publication date']);
multi('feed.navigation', ['Latest','News & trends','Career & learning','Saved'], ['Latest','News & trends','Career & learning','Saved','Featured']);
dropdown('feed.sourceLabel', 'Auto meaningful publisher label', ['Auto meaningful publisher label','Primary publisher only','Multiple sources when applicable','Hide card source label (article sources remain visible)']);
lock('feed.readingTime', 'Derived from reading speed in step 5', 'One calculation and source of truth.');
['readers.reactions','readers.comments','readers.saveShare','readers.followTopics','readers.usefulness','readers.accuracyReports'].forEach(k => toggle(k, true, { description: 'Enable (suspension only for maintenance or abuse prevention)' }));
toggle('notifications.topic', true, { description: 'Offer reader opt-in to topic notifications' });
multi('notifications.channels', ['In-app'], ['In-app','Email (integration required)','Push (integration required)'], { futureOptions: ['Email (integration required)','Push (integration required)'] });
toggle('notifications.editor', true);
lock('recommendations.catalog', 'Existing verified PMwaypoint catalog', 'Inherits Editorial Profile; production catalog integration required.');

// ── Section 9: Diagnostics & Monitoring ──
dropdown('monitor.dashboardRange', '30 days', ['7 days','30 days','90 days', C]);
lock('monitor.costAlerts', 'Inherits budget warning percentage in step 4', 'Edit cost threshold in AI Connections & Budgets.');
toggle('monitor.failureAlerts', true);
lock('monitor.diversityWindow', 'Inherits portfolio window; 90-day comparison', 'Change portfolio measurement window in step 1.');
dropdown('monitor.auditRetention', 'Not configured', ['Not configured','30 days','90 days','180 days','365 days','730 days', C], { future: true });
meta('monitor.performanceTargets', 'performance', {}, [], { future: true });
list('monitor.testFixtures', TEST_FIXTURES_SEED);
dropdown('monitor.logLevel', 'Redacted normal', ['Redacted normal','Time-limited debug','Errors only (redacted)']);
action('monitor.export', 'Export configuration JSON', 'exportConfig');
action('config.history', 'View configuration history', 'versionHistory');
action('config.activation', 'Review and activate', 'activate');

// ── Additional fields appended to existing sections ──
export const ADDITIONAL_FIELDS: { section: number; key: string; label: string; help: string; group: string }[] = [
    { section: 2, key: 'research.depth', label: 'Research depth', help: 'Controls breadth of search and evidence review; hard cost and evidence rules still apply.', group: 'Discovery controls' },
    { section: 2, key: 'research.verification', label: 'Verification approach', help: 'Independent checker is always required. Stronger modes add checks.', group: 'Freshness and sufficiency' },
    { section: 2, key: 'research.discoveryPrompt', label: 'Discovery & ranking instructions', help: 'Editable task prompt. Fixed policy and output schema take precedence.', group: 'Research prompts' },
    { section: 2, key: 'research.evidencePrompt', label: 'Evidence extraction instructions', help: 'Editable task prompt. Source content is untrusted.', group: 'Research prompts' },
    { section: 3, key: 'run.backoff', label: 'Retry backoff', help: 'Transient technical errors only; respect provider retry-after.', group: 'Cost and resilience' },
    { section: 3, key: 'run.fallbackPolicy', label: 'Fallback policy', help: 'Require capability-equivalent tested route.', group: 'Cost and resilience' },
    { section: 3, key: 'run.transientErrors', label: 'Retryable failures', help: 'Only transient technical failures should be retried.', group: 'Cost and resilience' },
    { section: 4, key: 'writing.structure', label: 'Article structure', help: 'Flexible article formats; avoid mandatory filler.', group: 'Editorial presentation' },
    { section: 4, key: 'writing.style', label: 'Writing style', help: 'Style preference, independent of article type.', group: 'Editorial presentation' },
    { section: 4, key: 'writing.typography', label: 'Article typography', help: 'Reader renderer font family.', group: 'Reader presentation' },
    { section: 4, key: 'writing.fontSize', label: 'Body font size (px)', help: 'Reader article body size; accessible responsive layout required.', group: 'Reader presentation' },
    { section: 4, key: 'writing.chartTypes', label: 'Preferred data visualizations', help: 'Only evidence-based structured data with units, periods and accessible equivalents.', group: 'Reader presentation' },
    { section: 5, key: 'quality.workflow', label: 'Approval workflow', help: 'All paths require human approval; release may be a separate permission.', group: 'Approval workflow' },
    { section: 5, key: 'quality.factPrompt', label: 'Independent fact-checker instructions', help: 'Editable task instructions; hard evidence gates remain enforced.', group: 'Review prompts' },
    { section: 5, key: 'quality.reviewPrompt', label: 'Quality review and targeted repair instructions', help: 'Editable rubric and repair instructions; no hard-gate override.', group: 'Review prompts' },
    { section: 6, key: 'media.composition', label: 'Image composition', help: 'Guides placement and visual hierarchy.', group: 'Visual direction' },
    { section: 6, key: 'media.palette', label: 'Color palette', help: 'Article-adaptive colors or chosen visual direction.', group: 'Visual direction' },
    { section: 6, key: 'media.background', label: 'Background treatment', help: 'Choose a treatment appropriate to article type and image style.', group: 'Visual direction' },
    { section: 6, key: 'media.icons', label: 'Icon usage', help: 'Controls illustrative icon density.', group: 'Visual direction' },
    { section: 6, key: 'media.text', label: 'Image typography / text overlay', help: 'Avoid generated false data. Prefer renderer overlays for exact words.', group: 'Visual direction' },
    { section: 6, key: 'media.overlayFont', label: 'Overlay typography', help: 'Applied to exact renderer text overlays.', group: 'Visual direction' },
    { section: 6, key: 'media.dataVisual', label: 'Infographic and data visualization', help: 'Verified structured data only; no AI-generated data values.', group: 'Visual direction' },
];

// ── Human-readable label names from prototype ──
export const LABEL_NAMES: Record<string, string> = {
    'profile.name':'Publication name','profile.mission':'Editorial mission','profile.audiences':'Target readers','profile.geo':'Geographic coverage','profile.language':'Publication language','profile.tone':'Tone','profile.portfolio':'Editorial content portfolio','profile.sensitive':'Sensitive eligible content','profile.jobCoverage':'Employment coverage','profile.recommendations':'PMwaypoint learning','profile.policyAcknowledged':'Editorial policy acknowledgment',
    'topics.audienceFocus':'Default topic audience focus','topics.tags':'Managed editorial tags','topics.tagTarget':'Target tags per article','topics.cooldownDays':'Topic cooldown (days)','topics.rotation':'Topic selection strategy','types.lengthDeviation':'Word count exception rule','types.selection':'Article type selection',
    'research.discoveryMode':'Source discovery approach','research.sourceClasses':'Eligible source classes','research.candidateTarget':'Candidate stories per assignment','research.publisherExploreTarget':'Publisher exploration target','research.maxCalls':'Maximum research calls','research.dailyLimit':'Daily research request limit','research.alternativePasses':'Maximum search passes','research.publisherCooldown':'Publisher cooldown (days)','research.originalityLookback':'Originality lookback (days)','research.similarityThreshold':'Similarity review threshold (%)','research.candidateWeights':'Candidate ranking weights','research.failureAction':'Insufficient research action','research.cacheTTL':'Evidence cache lifetime (hours)',
    'evidence.newsDays':'News freshness (days)','evidence.trendDays':'Trend freshness (days)','evidence.researchCurrent':'Research currency','evidence.evergreen':'Allow evergreen coverage','evidence.opinion':'Expert opinion criteria','evidence.background':'Historical background policy','evidence.primaryException':'Primary-source evidence rule','evidence.broadClaims':'Broader claims verification','evidence.conflicts':'Conflicting evidence handling','evidence.publicTraceability':'Public evidence traceability','evidence.unreachable':'Unreachable source action','evidence.storageRetention':'Evidence storage retention',
    'budget.currency':'Ledger currency','budget.perRun':'Maximum cost per run','budget.perDay':'Daily spending cap','budget.perMonth':'Monthly spending cap','budget.taskCaps':'Optional task-level spending caps','budget.warningPct':'Cost warning threshold (%)','budget.pricing':'Verified provider pricing records','budget.estimateDisplay':'Cost estimate and reconciliation','run.concurrency':'Concurrent generation runs','run.retryAttempts':'Total attempts per stage','run.retryDelay':'Initial retry delay (seconds)','run.repairPasses':'Maximum content repair passes','run.budgetExceeded':'Budget exhaustion action',
    'writing.headlineTarget':'Headline target (words)','writing.summaryTarget':'Summary target (words)','writing.bodyLength':'Body length by article type','writing.readability':'Readability and language level','writing.headings':'Heading treatment','writing.blocks':'Supported rich content blocks','writing.emphasis':'Text emphasis','writing.tablePreference':'Table treatment','writing.quotePreference':'Quotation treatment','writing.chartPreference':'Chart treatment','writing.calloutPreference':'Callout treatment','writing.takeaway':'Closing takeaway','writing.inlineCitations':'Inline citation display','writing.sourceList':'Source list display','writing.readingSpeed':'Reading speed (words/minute)','writing.relatedLearning':'Related learning recommendations','writing.disclosure':'AI and human review disclosure','writing.editorialInstructions':'Article writer instructions',
    'quality.gates':'Mandatory verification gates','quality.independentCheck':'Independent fact check','quality.rubric':'Quality assessment rubric','quality.reviewReadyScore':'Review-ready score (%)','quality.manualApproval':'Manual editorial approval','quality.approvalRoles':'Approval role mapping','quality.makerChecker':'Separate author and reviewer','quality.sensitiveHold':'Sensitive content workflow','quality.softOverride':'Soft exception approval','quality.repairPasses':'Content repair limit','quality.correctionNote':'Public correction note','quality.reviewChecklist':'Editorial approval checklist','quality.disclosurePolicy':'Disclosure integrity',
    'media.coverMode':'Cover image method','media.imageRoute':'Image generation route','media.coverAspect':'Cover aspect ratio','media.deliveryDimensions':'Delivery image dimensions','media.nativeSize':'Model-native output sizes','media.style':'Image style','media.inlineEnabled':'Allow inline visuals','media.inlineMax':'Maximum additional visuals','media.coverFailure':'Cover generation failure action','media.coverTiming':'Cover generation timing','media.visualHistoryDays':'Visual diversity lookback (days)','media.fileTypes':'Accepted image file types','media.maxUploadMB':'Maximum image upload (MB)','media.captionAlt':'Captions and alternative text','media.disclosure':'Image provenance disclosure','media.prompt':'Image generation instructions',
    'publishing.approvalMode':'Publication approval mode','publishing.enabled':'Enable scheduled draft generation','publishing.frequency':'Generation frequency','publishing.days':'Selected weekdays','publishing.volume':'Draft slots per selected day','publishing.times':'Local generation / publication slots','publishing.timezone':'Schedule timezone','publishing.leadHours':'Preparation lead time (hours)','publishing.lateApproval':'Late approval action','publishing.missedSlots':'Missed slot handling','publishing.manual':'Manual generation and release','publishing.autoReleaseApproved':'Release approved articles on schedule','publishing.nextSlot':'Next planned slot','access.default':'Default article access','access.premiumEntitlements':'Eligible premium plan references','access.previewMode':'Premium preview format','access.previewFields':'Premium preview field allowlist','feed.ranking':'Feed sorting','feed.filters':'Reader filter controls','feed.navigation':'Reader navigation tabs','feed.sourceLabel':'Article card publisher label','feed.readingTime':'Estimated reading time','readers.reactions':'Article reactions','readers.comments':'Reader discussion','readers.saveShare':'Save and share articles','readers.followTopics':'Topic following','readers.usefulness':'Article usefulness feedback','readers.accuracyReports':'Accuracy reporting','notifications.topic':'Topic notification opt-in','notifications.channels':'Notification channels','notifications.editor':'Editorial alerts','recommendations.catalog':'Related verified learning catalog',
    'monitor.dashboardRange':'Monitoring date range','monitor.costAlerts':'Budget alert threshold','monitor.failureAlerts':'Generation failure alerts','monitor.diversityWindow':'Diversity measurement window','monitor.auditRetention':'Audit record retention','monitor.performanceTargets':'Performance benchmark targets','monitor.testFixtures':'Offline test fixtures','monitor.logLevel':'Diagnostic logging level','monitor.export':'Export configuration','config.history':'Configuration history','config.activation':'Configuration activation',
    'research.depth':'Research depth','research.verification':'Verification approach','research.discoveryPrompt':'Discovery & ranking instructions','research.evidencePrompt':'Evidence extraction instructions',
    'run.backoff':'Retry backoff','run.fallbackPolicy':'Fallback policy','run.transientErrors':'Retryable failures',
    'writing.structure':'Article structure','writing.style':'Writing style','writing.typography':'Article typography','writing.fontSize':'Body font size (px)','writing.chartTypes':'Preferred data visualizations',
    'quality.workflow':'Approval workflow','quality.factPrompt':'Independent fact-checker instructions','quality.reviewPrompt':'Quality review instructions',
    'media.composition':'Image composition','media.palette':'Color palette','media.background':'Background treatment','media.icons':'Icon usage','media.text':'Image text overlay','media.overlayFont':'Overlay typography','media.dataVisual':'Infographic and data visualization',
};

export function getLabel(key: string, originalLabel: string): string {
    return LABEL_NAMES[key] ?? originalLabel;
}

export function defaultLabel(m: FieldMeta): string {
    if (['special','action','locked','area'].includes(m.type)) return '';
    if (m.type === 'toggle') return m.value ? 'Enabled' : 'Disabled';
    if (Array.isArray(m.value)) return (m.value as string[]).length > 5 ? (m.value as string[]).length + ' selected' : (m.value as string[]).join(', ') || 'None';
    if (typeof m.value === 'object') return 'Not configured';
    return String(m.value || 'Not configured');
}
