import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, CheckCircle2, Clock, RotateCcw, XCircle } from 'lucide-react';
import { apiFetch } from '../api';
import type { Quiz, QuizQuestion } from '../api';

interface GradedResult {
  total: number;
  score: number;
  percentage: number;
  breakdown: {
    question_id: number;
    question_text: string;
    selected_option: string | null;
    correct_option: string;
    is_correct: boolean;
    explanation: string;
  }[];
}

export default function QuizRunnerPage() {
  const { id } = useParams();
  const [quiz, setQuiz] = useState<Quiz | null>(null);
  const [questions, setQuestions] = useState<QuizQuestion[]>([]);
  const [answers, setAnswers] = useState<Record<number, string>>({});
  const [result, setResult] = useState<GradedResult | null>(null);
  const [secondsLeft, setSecondsLeft] = useState<number>(0);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    apiFetch<{ quiz: Quiz; questions: QuizQuestion[] }>(`/api/quizzes/${id}`)
      .then((res) => {
        setQuiz(res.quiz);
        setQuestions(res.questions);
        setSecondsLeft((res.quiz.time_limit_minutes || 15) * 60);
      })
      .finally(() => setLoading(false));
  }, [id]);

  useEffect(() => {
    if (!quiz || result || secondsLeft <= 0) return;
    const timer = setInterval(() => {
      setSecondsLeft((s) => (s > 0 ? s - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [quiz, result, secondsLeft]);

  async function submitQuiz() {
    if (!quiz) return;
    const res = await apiFetch<GradedResult>(`/api/quizzes/${quiz.id}/submit`, {
      method: 'POST',
      body: JSON.stringify({ answers }),
    });
    setResult(res);
  }

  function resetQuiz() {
    setAnswers({});
    setResult(null);
    if (quiz) setSecondsLeft((quiz.time_limit_minutes || 15) * 60);
  }

  if (loading) {
    return (
      <div className="page-wrap">
        <div className="card" style={{ padding: 48, textAlign: 'center', color: 'var(--ink-muted)' }}>
          Loading quiz...
        </div>
      </div>
    );
  }

  if (!quiz) {
    return (
      <div className="page-wrap">
        <div className="card" style={{ padding: 48, textAlign: 'center' }}>
          Quiz not found. <Link to="/quizzes">Back to Quizzes</Link>
        </div>
      </div>
    );
  }

  const mins = Math.floor(secondsLeft / 60);
  const secs = secondsLeft % 60;

  return (
    <div className="page-wrap" style={{ maxWidth: 880 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 18 }}>
        <Link to="/quizzes" className="btn btn-secondary btn-sm">
          <ArrowLeft size={15} /> Back to Quizzes
        </Link>
        {!result && (
          <div className="badge" style={{ fontFamily: 'var(--font-mono)', fontSize: 13, padding: '6px 12px' }}>
            <Clock size={14} /> {String(mins).padStart(2, '0')}:{String(secs).padStart(2, '0')}
          </div>
        )}
      </div>

      <div className="card" style={{ padding: 24, marginBottom: 20 }}>
        <div style={{ fontSize: 12.5, fontWeight: 700, color: 'var(--brand)', marginBottom: 4 }}>
          {quiz.semester_name} {quiz.subject_name ? `• ${quiz.subject_name}` : ''}
        </div>
        <h1 style={{ margin: '0 0 6px', fontSize: 24, fontWeight: 800 }}>{quiz.title}</h1>
        <p style={{ margin: 0, color: 'var(--ink-secondary)', fontSize: 14.5 }}>{quiz.description}</p>
      </div>

      {result && (
        <div
          className="card"
          style={{
            padding: 24,
            marginBottom: 20,
            borderColor: 'var(--brand)',
            background: 'var(--brand-soft)',
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 16,
          }}
        >
          <div>
            <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--brand)' }}>QUIZ COMPLETED</div>
            <div style={{ fontSize: 28, fontWeight: 800 }}>
              {result.score} / {result.total} ({result.percentage}%)
            </div>
          </div>
          <button className="btn btn-primary" onClick={resetQuiz}>
            <RotateCcw size={15} /> Retake Quiz
          </button>
        </div>
      )}

      {questions.length === 0 ? (
        <div className="card" style={{ padding: 40, textAlign: 'center', color: 'var(--ink-muted)' }}>
          No questions have been added to this quiz yet. Add questions from the Admin Panel.
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          {questions.map((q, idx) => {
            const graded = result?.breakdown.find((b) => b.question_id === q.id);
            const options: { key: 'A' | 'B' | 'C' | 'D'; text: string }[] = [
              { key: 'A', text: q.option_a },
              { key: 'B', text: q.option_b },
              { key: 'C', text: q.option_c },
              { key: 'D', text: q.option_d },
            ];

            return (
              <div key={q.id} className="card" style={{ padding: 20 }}>
                <div style={{ fontWeight: 700, fontSize: 15.5, marginBottom: 14 }}>
                  <span style={{ color: 'var(--brand)', marginRight: 8 }}>Q{idx + 1}.</span>
                  {q.question_text}
                </div>

                <div style={{ display: 'grid', gap: 9 }}>
                  {options.map((opt) => {
                    const isSelected = answers[q.id] === opt.key;
                    const isCorrect = graded?.correct_option === opt.key;
                    const isWrongSelected = graded && isSelected && !isCorrect;

                    let borderColor = isSelected ? 'var(--brand)' : 'var(--border)';
                    let bg = isSelected ? 'var(--brand-soft)' : 'var(--surface)';
                    if (graded) {
                      if (isCorrect) {
                        borderColor = 'var(--brand)';
                        bg = 'var(--brand-soft)';
                      } else if (isWrongSelected) {
                        borderColor = 'var(--danger)';
                        bg = 'var(--danger-soft)';
                      }
                    }

                    return (
                      <button
                        key={opt.key}
                        type="button"
                        disabled={Boolean(result)}
                        onClick={() => setAnswers((prev) => ({ ...prev, [q.id]: opt.key }))}
                        style={{
                          textAlign: 'left',
                          padding: '11px 14px',
                          borderRadius: 9,
                          border: `1.5px solid ${borderColor}`,
                          background: bg,
                          cursor: result ? 'default' : 'pointer',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: 10,
                          fontSize: 14,
                          fontWeight: isSelected || isCorrect ? 600 : 500,
                        }}
                      >
                        <span>
                          <strong style={{ marginRight: 10, fontFamily: 'var(--font-mono)' }}>{opt.key}.</strong>
                          {opt.text}
                        </span>
                        {graded && isCorrect && <CheckCircle2 size={17} color="var(--brand)" />}
                        {graded && isWrongSelected && <XCircle size={17} color="var(--danger)" />}
                      </button>
                    );
                  })}
                </div>

                {graded?.explanation && (
                  <div
                    style={{
                      marginTop: 12,
                      padding: 12,
                      borderRadius: 8,
                      background: 'var(--surface-muted)',
                      fontSize: 13.5,
                      color: 'var(--ink-secondary)',
                    }}
                  >
                    <strong>Explanation:</strong> {graded.explanation}
                  </div>
                )}
              </div>
            );
          })}

          {!result && (
            <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 8 }}>
              <button className="btn btn-primary" style={{ padding: '12px 28px', fontSize: 15 }} onClick={submitQuiz}>
                Submit Quiz ({Object.keys(answers).length}/{questions.length} answered)
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
