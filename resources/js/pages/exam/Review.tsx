import { useApplicationPage as usePage } from '@/hooks/use-application-page';
import { applicationUrl } from '@/lib/application-url';
import { Head, Link } from '@inertiajs/react';
import { ArrowLeft } from 'lucide-react';
import { ExamPage, type ExamResponses } from '@/components/exam/ExamShared';
import { PmpExamReviewView, type ReviewQuestionIndex } from '@/components/exam/PmpExamReviewView';
import { PmpQuestionAiChat } from '@/components/exam/PmpQuestionAiChat';
import type { ReviewFilter } from '@/components/exam/pmpReviewContent';
import type { DashboardShellData } from '@/types/dashboard';
const noInitialQuestions: [] = [];

export default function Review({ shell, attempt, questionIndex, questionBatchSize, responses }: {
    shell: DashboardShellData;
    attempt: { id: number; total: number; correct: number };
    questionIndex: ReviewQuestionIndex[];
    questionBatchSize: number;
    responses: ExamResponses;
}) {
    const page = usePage<{auth?: {user?: {settings?: {show_rationales?: boolean}} | null}}>();
    const query = new URLSearchParams(page.url.split('?')[1] ?? '');
    const requested = query.get('filter');
    const initial: ReviewFilter = requested === 'incorrect' || requested === 'missed' ? 'missed'
        : requested === 'unanswered' || requested === 'flagged' ? requested : 'all';
    return <ExamPage shell={shell} className="pm-exam-review-page">
        <Head title="Question Review & Detailed Explanation | PMwaypoint"/>
        <PmpExamReviewView key={attempt.id} questions={noInitialQuestions} remote={{ attemptId: attempt.id, index: questionIndex, batchSize: questionBatchSize }} responses={responses} total={attempt.total} correct={attempt.correct} initial={initial} showRationales={page.props.auth?.user?.settings?.show_rationales !== false}
            actions={<Link className="pm-review-outline-button" href={applicationUrl("/exams/pmp?tab=history")}><ArrowLeft aria-hidden="true" size={15}/>Back to Exam History</Link>}
            renderQuestionFooter={(question) => <PmpQuestionAiChat key={question.id} attemptId={attempt.id} questionId={question.id}/>}/>
    </ExamPage>;
}
