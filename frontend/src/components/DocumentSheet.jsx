import { formatDeadline, deadlineTone } from '../lib/format';
import Button from './Button';
import ProgressBar from './ProgressBar';
import EmptyState from './EmptyState';
import { ArrowLeft, FileText } from '../icons';

const DOW = ['일', '월', '화', '수', '목', '금', '토'];

// 문서 상세와 일정 상세가 같은 서류 한 장을 쓴다.
export default function DocumentSheet({
  doc,
  checks,
  onToggle,
  onBack,
  reanalyzing,
  onReanalyze,
  memo,
  onMemo,
  savedAt,
  onSaveMemo,
}) {
  const total = checks.length;
  const completedCount = checks.filter((c) => c.done).length;
  const missing = total - completedCount;
  const tone = deadlineTone(doc.deadlineDate);
  const hot = tone === 'urgent' || tone === 'past';
  const deadlineDate = doc.deadlineDate ? new Date(doc.deadlineDate) : null;
  const dateOk = deadlineDate && !isNaN(deadlineDate.getTime());

  return (
    <div className="detail-page">
      <Button variant="outline" size="sm" icon={ArrowLeft} className="detail-back" onClick={onBack}>
        돌아가기
      </Button>

      <section className={`urgent ${hot ? 'urgent-hot' : ''}`} aria-labelledby="detail-title">
        <div className="urgent-date">
          {dateOk ? (
            <>
              <span className="urgent-month">{deadlineDate.getMonth() + 1}월</span>
              <span className="urgent-day">{deadlineDate.getDate()}</span>
              <span className="urgent-dow">{DOW[deadlineDate.getDay()]}요일</span>
            </>
          ) : (
            <span className="urgent-dow">날짜 미정</span>
          )}
        </div>
        <div className="urgent-body">
          <div className={`urgent-dday ${hot ? 'urgent-dday-hot' : ''}`}>
            {formatDeadline(doc.deadlineDate)}
            {doc.deadlineDesc ? <span className="detail-dday-desc">{doc.deadlineDesc}</span> : null}
          </div>
          <h2 id="detail-title" className="urgent-title">{doc.title}</h2>
          {doc.upload && <p className="t-caption detail-uploaded">{doc.upload}에 올렸어요</p>}
          <p className="urgent-msg">
            {total === 0 ? '이 서류에는 준비물이 없어요.'
              : missing === 0 ? '준비물을 모두 챙겼어요.'
                : `서류 ${missing}개를 더 준비해주세요.`}
          </p>

          {total === 0 && doc.extractionFailed ? (
            <EmptyState
              icon={FileText}
              title="서류 목록을 추출하지 못했어요"
              desc="문서가 스캔본이거나 형식이 특이할 때 생깁니다. 다시 불러오면 그 사이 분석이 끝났는지 확인할 수 있어요."
              actionLabel={reanalyzing ? '다시 불러오는 중...' : '다시 불러오기'}
              onAction={reanalyzing ? undefined : onReanalyze}
            />
          ) : total > 0 ? (
            <>
              <ProgressBar value={completedCount} total={total} />
              <ul className="urgent-checks">
                {checks.map((c, idx) => (
                  <li key={`${c.name}-${idx}`} className="prep-item">
                    <label className="detail-check">
                      <input type="checkbox" checked={c.done} onChange={() => onToggle(c.name, c.done)} />
                      <span className={`prep-name ${c.done ? 'prep-name-done' : ''}`}>{c.name}</span>
                    </label>
                  </li>
                ))}
              </ul>
              <p className="t-caption">체크하면 바로 저장돼요.</p>
            </>
          ) : null}
        </div>
      </section>

      <details className="detail-fold">
        <summary>문서 요약</summary>
        <p className="detail-summary-text">{doc.summary || '이 서류에는 요약이 없어요.'}</p>
      </details>

      <details className="detail-fold">
        <summary>메모</summary>
        <div className="detail-fold-body">
          <textarea
            className="field-input memo-textarea"
            value={memo}
            onChange={(e) => onMemo(e.target.value)}
            placeholder="이 서류에 적을 말을 남겨 두세요"
            aria-label="메모"
          />
          <div className="detail-memo-actions">
            {savedAt && <span className="t-caption">마지막 저장 {new Date(savedAt).toLocaleString('ko-KR')}</span>}
            <Button variant="primary" size="sm" onClick={onSaveMemo}>메모 저장</Button>
          </div>
        </div>
      </details>
    </div>
  );
}
