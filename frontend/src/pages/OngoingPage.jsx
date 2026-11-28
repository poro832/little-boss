import { useState } from 'react';
import { useDocuments } from '../lib/useDocuments';
import { formatDeadline, deadlineTone } from '../lib/format';
import { deleteDocument, updateChecklistItem, setDocumentCompleted } from '../lib/api';
import DocSegment from '../components/DocSegment';
import Button from '../components/Button';
import ProgressBar from '../components/ProgressBar';
import EmptyState from '../components/EmptyState';
import Skeleton from '../components/Skeleton';
import ConfirmDialog from '../components/ConfirmDialog';
import { ListCheck, Trash } from '../icons';

function dateParts(dateStr) {
  if (!dateStr) return null;
  const dt = new Date(dateStr);
  if (isNaN(dt.getTime())) return null;
  return { month: dt.getMonth() + 1, day: dt.getDate() };
}

export default function OngoingPage({ onNavTo, toast }) {
  const { docs, loading, error, reload } = useDocuments();
  const [checkState, setCheckState] = useState({}); // `${docId}::${name}` -> bool (낙관적 오버라이드)
  const [deletingId, setDeletingId] = useState(null);
  const [completingId, setCompletingId] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null); // { id, title }

  const handleComplete = async (docId) => {
    setCompletingId(docId);
    try {
      const { data } = await setDocumentCompleted(docId, true);
      if (!data.success) throw new Error(data.message || '완료 처리 실패');
      toast('완료 처리했어요');
      await reload?.();
    } catch (e) {
      toast('완료 처리 실패: ' + (e.response?.data?.message || e.message));
    } finally {
      setCompletingId(null);
    }
  };

  const requestDelete = (e, docId, title) => {
    e.stopPropagation();
    setDeleteTarget({ id: docId, title });
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    const { id } = deleteTarget;
    setDeletingId(id);
    try {
      await deleteDocument(id);
      reload?.();
    } catch (err) {
      toast('삭제 실패: ' + (err.response?.data?.message || err.message));
    } finally {
      setDeletingId(null);
      setDeleteTarget(null);
    }
  };

  const cancelDelete = () => setDeleteTarget(null);

  // 진행 중 = 분석 완료(done) & 아직 완료 처리 안 함 (마감 지나도 완료 전엔 진행 중에 유지)
  const ongoing = docs.filter((d) => {
    if (d.status !== 'done') return d.status !== 'error'; // 처리중 문서도 표시
    return !d.completed;
  });

  const toggleCheck = async (docId, name, current) => {
    const key = `${docId}::${name}`;
    const next = !current;
    setCheckState((s) => ({ ...s, [key]: next })); // 즉시 반영
    try {
      const { data } = await updateChecklistItem(docId, name, next);
      if (!data.success) throw new Error(data.message || '저장 실패');
    } catch (e) {
      setCheckState((s) => ({ ...s, [key]: current })); // 롤백
      toast('체크리스트 저장 실패: ' + (e.response?.data?.message || e.message));
    }
  };

  return (
    <div className="doc-page">
      <DocSegment current="sub-ongoing" onNavTo={onNavTo} />
      <p className="doc-head t-body">체크하면 바로 저장돼요.</p>

      {loading && <Skeleton rows={3} />}
      {error && <div className="card doc-error">{error}</div>}
      {!loading && !error && ongoing.length === 0 && (
        <EmptyState
          icon={ListCheck}
          title="진행 중인 서류가 없어요"
          desc="문서를 올리면 마감과 준비 서류가 여기에 정리돼요."
          actionLabel="문서 업로드"
          onAction={() => onNavTo('sub-upload')}
        />
      )}

      <div className="doc-list">
        {ongoing.map((doc) => {
          const checks = doc.checks.map((c) => {
            const key = `${doc.doc_id}::${c.l}`;
            return { ...c, done: key in checkState ? checkState[key] : c.done };
          });
          const doneCount = checks.filter((c) => c.done).length;
          const missing = doc.total - doneCount;
          const processing = doc.status !== 'done';
          const canComplete = doc.total === 0 || doneCount === doc.total;
          const tone = deadlineTone(doc.deadlineDate);
          const parts = dateParts(doc.deadlineDate);
          const open = () => onNavTo('schedule-detail', doc.title);

          return (
            <article key={doc.doc_id} className="doc-sheet">
              <div className="doc-sheet-head">
                <span className={`sched-date ${tone === 'urgent' ? 'sched-date-urgent' : ''} ${tone === 'past' ? 'sched-date-passed' : ''}`}>
                  <span className="sched-date-m">{parts ? `${parts.month}월` : '날짜'}</span>
                  <span className="sched-date-d">{parts ? parts.day : '—'}</span>
                </span>
                <div className="doc-sheet-main">
                  <button type="button" className="doc-card-title" onClick={open}>
                    {doc.title}
                  </button>
                  <p className="doc-sheet-msg">
                    {processing && <span className="spinner" />}
                    {processing ? '분석하고 있어요. 보통 30초에서 2분 걸려요.'
                      : doc.total === 0 ? '이 서류에는 준비물이 없어요.'
                        : missing === 0 ? '준비물을 모두 챙겼어요.'
                          : `서류 ${missing}개를 더 준비해주세요.`}
                  </p>
                </div>
                <span className={`sched-dday ${tone === 'urgent' ? 'sched-dday-urgent' : ''} ${tone === 'past' ? 'sched-dday-passed' : ''}`}>
                  {formatDeadline(doc.deadlineDate)}
                </span>
                <button
                  type="button"
                  className="icon-btn"
                  onClick={(e) => requestDelete(e, doc.doc_id, doc.title)}
                  disabled={deletingId === doc.doc_id}
                  title="삭제"
                  aria-label={`${doc.title} 삭제`}
                >
                  <Trash size={15} />
                </button>
              </div>

              {!processing && checks.length > 0 && (
                <>
                  <ProgressBar value={doneCount} total={doc.total} />
                  <ul className="urgent-checks">
                    {checks.map((c, idx) => (
                      <li key={`${c.l}-${idx}`} className="prep-item">
                        <label className="detail-check">
                          <input
                            type="checkbox"
                            checked={c.done}
                            onChange={() => toggleCheck(doc.doc_id, c.l, c.done)}
                          />
                          <span className={`prep-name ${c.done ? 'prep-name-done' : ''}`}>{c.l}</span>
                        </label>
                      </li>
                    ))}
                  </ul>
                </>
              )}

              {!processing && canComplete && (
                <Button
                  variant="primary"
                  size="sm"
                  onClick={() => handleComplete(doc.doc_id)}
                  disabled={completingId === doc.doc_id}
                >
                  {completingId === doc.doc_id ? '완료 처리 중...' : '완료 처리'}
                </Button>
              )}
            </article>
          );
        })}
      </div>

      <ConfirmDialog
        open={!!deleteTarget}
        title="이 서류를 삭제할까요?"
        desc={deleteTarget ? `'${deleteTarget.title}'을 삭제합니다. 되돌릴 수 없어요.` : ''}
        confirmLabel="삭제"
        cancelLabel="취소"
        tone="danger"
        busy={!!deleteTarget && deletingId === deleteTarget.id}
        onConfirm={confirmDelete}
        onCancel={cancelDelete}
      />
    </div>
  );
}
