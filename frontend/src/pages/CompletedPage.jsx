import { useState } from 'react';
import { useDocuments } from '../lib/useDocuments';
import { deleteDocument, setDocumentCompleted } from '../lib/api';
import { deadlineTone } from '../lib/format';
import DocSegment from '../components/DocSegment';
import Button from '../components/Button';
import EmptyState from '../components/EmptyState';
import Skeleton from '../components/Skeleton';
import ConfirmDialog from '../components/ConfirmDialog';
import { CheckCircle, Trash } from '../icons';

function dateParts(dateStr) {
  if (!dateStr) return null;
  const dt = new Date(dateStr);
  if (isNaN(dt.getTime())) return null;
  return { month: dt.getMonth() + 1, day: dt.getDate() };
}

export default function CompletedPage({ onNavTo, toast }) {
  const { docs: allDocs, loading, error, reload } = useDocuments();
  const [hidden, setHidden] = useState([]);
  const [deleteTarget, setDeleteTarget] = useState(null); // docId
  const [deleting, setDeleting] = useState(false);
  const [reopeningId, setReopeningId] = useState(null);

  const handleReopen = async (docId) => {
    setReopeningId(docId);
    try {
      const { data } = await setDocumentCompleted(docId, false);
      if (!data.success) throw new Error(data.message || '되돌리기 실패');
      toast('진행 중으로 되돌렸어요');
      await reload?.();
    } catch (e) {
      toast('되돌리기 실패: ' + (e.response?.data?.message || e.message));
    } finally {
      setReopeningId(null);
    }
  };

  // 완료 처리한 문서만
  const docs = allDocs.filter((d) => {
    if (hidden.includes(d.doc_id)) return false;
    return d.status === 'done' && d.completed;
  });

  const handleDeleteConfirm = async () => {
    if (!deleteTarget) return;
    const docId = deleteTarget;
    setDeleting(true);
    try {
      await deleteDocument(docId);
      setHidden((prev) => [...prev, docId]); // 즉시 숨김
      toast('삭제했어요');
      reload?.(); // 서버 목록 갱신
    } catch (e) {
      toast('삭제 실패: ' + (e.response?.data?.message || e.message));
    } finally {
      setDeleting(false);
      setDeleteTarget(null);
    }
  };

  return (
    <div className="doc-page">
      <DocSegment current="sub-completed" onNavTo={onNavTo} />
      <p className="doc-head t-body">끝낸 서류예요. 되돌리면 다시 진행 중으로 돌아가요.</p>

      {loading && <Skeleton rows={3} />}
      {error && <div className="card doc-error">{error}</div>}
      {!loading && !error && docs.length === 0 && (
        <EmptyState icon={CheckCircle} title="완료된 서류가 없어요" desc="준비를 끝내고 완료하면 여기에 모여요." />
      )}

      <div className="doc-list">
        {docs.map((doc) => {
          const doneCount = doc.checks.filter((c) => c.done).length;
          const missing = doc.checks.length - doneCount;
          const parts = dateParts(doc.deadlineDate);
          const tone = deadlineTone(doc.deadlineDate);

          return (
            <article key={doc.doc_id} className="doc-sheet">
              <div className="doc-sheet-head">
                <span className={`sched-date ${tone === 'urgent' ? 'sched-date-urgent' : ''} ${tone === 'past' ? 'sched-date-passed' : ''}`}>
                  <span className="sched-date-m">{parts ? `${parts.month}월` : '날짜'}</span>
                  <span className="sched-date-d">{parts ? parts.day : '—'}</span>
                </span>
                <div className="doc-sheet-main">
                  <button type="button" className="doc-card-title" onClick={() => onNavTo('schedule-detail', doc.title)}>
                    {doc.title}
                  </button>
                  <p className="doc-sheet-msg">
                    {doc.checks.length === 0 ? '준비물 없이 완료했어요.'
                      : missing === 0 ? '준비물을 모두 챙기고 완료했어요.'
                        : `서류 ${missing}개를 남기고 완료했어요.`}
                  </p>
                </div>
              </div>
              <div className="doc-sheet-actions">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => handleReopen(doc.doc_id)}
                  disabled={reopeningId === doc.doc_id}
                >
                  {reopeningId === doc.doc_id ? '되돌리는 중...' : '진행 중으로 되돌리기'}
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  icon={Trash}
                  onClick={() => setDeleteTarget(doc.doc_id)}
                >
                  삭제
                </Button>
              </div>
            </article>
          );
        })}
      </div>

      <ConfirmDialog
        open={!!deleteTarget}
        title="이 서류를 삭제할까요?"
        desc="삭제한 서류는 되돌릴 수 없어요."
        confirmLabel="삭제"
        cancelLabel="취소"
        tone="danger"
        busy={deleting}
        onConfirm={handleDeleteConfirm}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
