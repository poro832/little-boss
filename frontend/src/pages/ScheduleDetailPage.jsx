import { useState, useEffect } from 'react';
import { useDocuments } from '../lib/useDocuments';
import { updateChecklistItem, pollUntilDone, toScreenDoc } from '../lib/api';
import DocumentSheet from '../components/DocumentSheet';
import Button from '../components/Button';
import EmptyState from '../components/EmptyState';
import Skeleton from '../components/Skeleton';
import { ArrowLeft, Calendar } from '../icons';

export default function ScheduleDetailPage({ title, prevSub, onNavTo, toast }) {
  const { docs: serverDocs, loading, reload } = useDocuments();
  const [checkState, setCheckState] = useState({}); // name -> bool (낙관적 오버라이드)
  const [reanalyzing, setReanalyzing] = useState(false);
  const [memo, setMemo] = useState('');
  const [savedAt, setSavedAt] = useState('');

  // 문서 이름으로 찾는다. 달력에서 누른 날짜는 주소에만 남고, 매칭에는 쓰지 않는다.
  const matched = serverDocs.find((d) => d.title === title || d.filename === title);
  const docId = matched?.doc_id;
  const memoKey = docId ? `docMemo_${docId}` : null;

  // 메모 로드 (doc_id 기준 — 문서·일정 상세가 같은 메모 공유). 차단 환경에서도 화면이 깨지지 않도록 try/catch
  useEffect(() => {
    if (!memoKey) { setMemo(''); setSavedAt(''); return; }
    try {
      setMemo(localStorage.getItem(memoKey) || '');
      setSavedAt(localStorage.getItem(`${memoKey}:at`) || '');
    } catch {
      setMemo('');
      setSavedAt('');
    }
  }, [memoKey]);

  if (loading) return <Skeleton rows={2} />;
  if (!matched) {
    return (
      <div>
        <Button variant="outline" size="sm" icon={ArrowLeft} onClick={() => onNavTo(prevSub || 'sub-schedule')}>
          돌아가기
        </Button>
        <EmptyState icon={Calendar} title="일정을 찾을 수 없어요" />
      </div>
    );
  }

  const mergedChecks = (matched.checks || []).map((c) => ({
    name: c.l,
    done: c.l in checkState ? checkState[c.l] : c.done,
  }));

  const toggleCheck = async (name, current) => {
    const next = !current;
    setCheckState((s) => ({ ...s, [name]: next })); // 즉시 반영
    try {
      const { data: res } = await updateChecklistItem(docId, name, next);
      if (!res.success) throw new Error(res.message || '저장 실패');
    } catch (e) {
      setCheckState((s) => ({ ...s, [name]: current })); // 롤백
      toast('체크리스트 저장 실패: ' + (e.response?.data?.message || e.message));
    }
  };

  const handleReanalyze = async () => {
    setReanalyzing(true);
    try {
      const fresh = await pollUntilDone(docId);
      const freshScreenDoc = toScreenDoc(fresh);
      setCheckState({});
      await reload?.();
      // pollUntilDone은 기존 분석 결과를 다시 읽어올 뿐, 재분석을 트리거하지 않는다.
      // 그 사이 분석이 끝나 있었다면 성공, 여전히 실패 상태면 그대로 알린다 — 거짓 성공 토스트 금지.
      if (freshScreenDoc.extractionFailed) {
        toast('서류 목록을 다시 불러왔지만 여전히 추출하지 못했어요. 문서를 다시 올려보세요.');
      } else {
        toast('다시 분석했어요');
      }
    } catch (e) {
      toast('다시 불러오기 실패: ' + (e.response?.data?.message || e.message));
    } finally {
      setReanalyzing(false);
    }
  };

  const saveMemo = () => {
    const now = new Date().toISOString();
    try {
      if (memoKey) {
        localStorage.setItem(memoKey, memo);
        localStorage.setItem(`${memoKey}:at`, now);
      }
    } catch {
      /* 차단 환경 — 저장은 실패해도 화면은 계속 동작 */
    }
    setSavedAt(now);
    toast('메모를 저장했어요');
  };

  return (
    <DocumentSheet
      doc={matched}
      checks={mergedChecks}
      onToggle={toggleCheck}
      onBack={() => onNavTo(prevSub || 'sub-schedule')}
      reanalyzing={reanalyzing}
      onReanalyze={handleReanalyze}
      memo={memo}
      onMemo={setMemo}
      savedAt={savedAt}
      onSaveMemo={saveMemo}
    />
  );
}
