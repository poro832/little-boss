import { useState, useEffect } from 'react';
import { updateChecklistItem, pollUntilDone, toScreenDoc, getDocument } from '../lib/api';
import DocumentSheet from '../components/DocumentSheet';
import EmptyState from '../components/EmptyState';
import Skeleton from '../components/Skeleton';
import { FileText } from '../icons';

export default function DocumentDetailPage({ data, docId, prevSub, onNavTo, toast }) {
  const [screenDoc, setScreenDoc] = useState(data);
  const [checkState, setCheckState] = useState({}); // name -> bool (낙관적 오버라이드)
  const [reanalyzing, setReanalyzing] = useState(false);
  const [memo, setMemo] = useState('');
  const [savedAt, setSavedAt] = useState('');
  const [loading, setLoading] = useState(false);

  // 상세로 새로 진입하면(다른 문서로 이동) 최신 prop으로 동기화
  useEffect(() => { setScreenDoc(data); }, [data]);

  // 주소로 바로 들어오거나 새로고침하면 객체 없이 id만 온다. 그때는 직접 불러온다.
  useEffect(() => {
    if (data || !docId) return;
    let alive = true;
    setLoading(true);
    getDocument(docId)
      .then((r) => {
        const d = r?.data?.document;
        if (alive && d) setScreenDoc(toScreenDoc(d));
      })
      .catch(() => { /* 아래 '문서를 찾을 수 없어요'로 떨어진다 */ })
      .finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, [data, docId]);

  const doc = screenDoc;
  const memoKey = doc ? `docMemo_${doc.doc_id}` : null;

  // 메모 로드 (doc_id 기준 — 차단 환경에서도 화면이 깨지지 않도록 try/catch)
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

  if (loading) return <Skeleton rows={3} />;
  if (!doc) return <EmptyState icon={FileText} title="문서를 찾을 수 없어요" />;

  // 체크리스트는 백엔드(doc.checks)를 기준으로 표시, checkState로 낙관적 오버라이드
  const mergedChecks = (doc.checks || []).map((c) => ({
    name: c.l,
    done: c.l in checkState ? checkState[c.l] : c.done,
  }));

  const toggleCheck = async (name, current) => {
    const next = !current;
    setCheckState((s) => ({ ...s, [name]: next })); // 즉시 반영
    try {
      const { data: res } = await updateChecklistItem(doc.doc_id, name, next);
      if (!res.success) throw new Error(res.message || '저장 실패');
    } catch (e) {
      setCheckState((s) => ({ ...s, [name]: current })); // 롤백
      toast('체크리스트 저장 실패: ' + (e.response?.data?.message || e.message));
    }
  };

  const handleReanalyze = async () => {
    setReanalyzing(true);
    try {
      const fresh = await pollUntilDone(doc.doc_id);
      const freshScreenDoc = toScreenDoc(fresh);
      setScreenDoc(freshScreenDoc);
      setCheckState({});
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
      doc={doc}
      checks={mergedChecks}
      onToggle={toggleCheck}
      onBack={() => onNavTo(prevSub || 'sub-home')}
      reanalyzing={reanalyzing}
      onReanalyze={handleReanalyze}
      memo={memo}
      onMemo={setMemo}
      savedAt={savedAt}
      onSaveMemo={saveMemo}
    />
  );
}
