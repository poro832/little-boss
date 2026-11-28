import { useState, useEffect } from 'react';
import { useDocuments } from '../lib/useDocuments';
import { deadlineInfo, formatDeadline, deadlineTone, greeting } from '../lib/format';
import { getUser } from '../lib/auth';
import { cacheDeadlineSummary, readDeadlineSummary } from '../lib/push';
import { shouldShowOnboarding } from '../lib/onboarding';
import Onboarding from '../components/Onboarding';
import Card from '../components/Card';
import Chip from '../components/Chip';
import Button from '../components/Button';
import ProgressBar from '../components/ProgressBar';
import Skeleton from '../components/Skeleton';
import { ChevronRight, CheckCircle, Sparkle, Upload, Calendar, ListCheck, Bell } from '../icons';

const DOW = ['일', '월', '화', '수', '목', '금', '토'];

// 마감이 남아 있고 아직 끝내지 않은 문서. 히어로·다음마감·오프라인 요약이 같은 기준을 쓴다.
const isUpcoming = (d) =>
  d.status === 'done' && d.deadlineDate && !deadlineInfo(d.deadlineDate).isPast && !d.completed;
const daysLeft = (d) => deadlineInfo(d.deadlineDate).days ?? 99999;
const doneOf = (d) => d.checks.filter((c) => c.done).length;

function prepCaption(d) {
  if (d.completed) return '완료했어요';
  if (d.total === 0) return '준비물 없음';
  const done = doneOf(d);
  if (done === d.total) return '준비 완료';
  return `준비 ${done}/${d.total}`;
}

// 상단 날짜 라벨 — "9월 28일 월요일"
function todayLabel() {
  const n = new Date();
  return `${n.getMonth() + 1}월 ${n.getDate()}일 ${DOW[n.getDay()]}요일`;
}

// 팁은 고정 문구를 날짜로 돌린다. 매번 같은 문장이면 배너가 배경처럼 읽힌다.
const TIPS = [
  '가족관계증명서는 정부24에서 온라인으로 발급할 수 있어요.',
  '재학증명서는 학교 포털에서 즉시 출력되는 경우가 많아요.',
  '마감 하루 전에는 제출처의 접수 시간을 한 번 더 확인해 보세요.',
  '스캔본이 흐리면 분석 정확도가 떨어져요. 밝은 곳에서 찍어주세요.',
];

export default function DashboardPage({ onNavTo }) {
  const { docs, loading, error } = useDocuments();
  // 처음 연 사용자에게만 1회. 판단은 lib/onboarding 이 한다.
  const [showOnboard, setShowOnboard] = useState(() => shouldShowOnboarding());

  // 조회에 성공할 때마다 마감 요약을 남겨둔다. 오프라인에서 앱을 열면 이걸 보여준다.
  useEffect(() => {
    if (loading || error) return;
    cacheDeadlineSummary(
      docs.filter(isUpcoming).sort((a, b) => daysLeft(a) - daysLeft(b))
        .map((d) => ({ title: d.title, date: d.deadlineDate, doc_id: d.doc_id }))
    );
  }, [docs, loading, error]);

  if (loading) return <Skeleton rows={3} />;

  // 네트워크가 끊겨 아무것도 못 받았으면 마지막으로 저장한 요약을 보여준다.
  if (error && docs.length === 0) {
    const cached = readDeadlineSummary();
    if (cached.items.length > 0) {
      return (
        <div className="dash">
          <div className="dash-date">{todayLabel()}</div>
          <h2 className="dash-hello">{greeting()}, {getUser().name}님</h2>
          <Card title="오프라인 · 마지막으로 저장된 마감" className="offline-card">
            <div className="t-caption offline-synced">
              {new Date(cached.syncedAt).toLocaleString('ko-KR')} 기준 · 이후 변경은 반영되지 않았습니다
            </div>
            {cached.items.map((it) => (
              <div key={it.doc_id || it.title} className="offline-row">
                <span className="t-body">{it.title}</span>
                <Chip tone={deadlineTone(it.date) === 'urgent' ? 'danger' : 'brand'}>
                  {formatDeadline(it.date)}
                </Chip>
              </div>
            ))}
          </Card>
        </div>
      );
    }
  }

  const live = docs.filter(isUpcoming).sort((a, b) => daysLeft(a) - daysLeft(b));
  const hero = live[0] || null;
  const upcoming = live.slice(1);

  const heroDone = hero ? doneOf(hero) : 0;
  const heroMissing = hero ? hero.total - heroDone : 0;
  const heroDate = hero?.deadlineDate ? new Date(hero.deadlineDate) : null;
  const heroDateOk = heroDate && !isNaN(heroDate.getTime());
  const heroHot = hero ? deadlineTone(hero.deadlineDate) === 'urgent' : false;

  // 위에 이미 나온 서류(오늘 서류, 그다음 마감)는 빼서 같은 제목이 반복되지 않게 한다.
  const shownIds = new Set([
    ...(hero ? [hero.doc_id] : []),
    ...upcoming.slice(0, 3).map((d) => d.doc_id),
  ]);
  const analyzed = docs
    .filter((d) => d.status === 'done' && !shownIds.has(d.doc_id))
    .sort((a, b) => (b.upload || '').localeCompare(a.upload || ''));
  const recentDocs = analyzed.slice(0, 3);

  const tip = TIPS[new Date().getDate() % TIPS.length];

  return (
    <div className="dash">
      <Onboarding
        open={showOnboard}
        onClose={() => setShowOnboard(false)}
        onGoUpload={() => onNavTo('sub-upload')}
      />

      <header className="dash-head">
        <div>
          <div className="dash-date">{todayLabel()}</div>
          <h2 className="dash-hello">{greeting()}, {getUser().name}님</h2>
          <p className="dash-sub">
            {hero
              ? '오늘 이것부터 보면 됩니다.'
              : '지금은 급한 마감이 없어요.'}
          </p>
        </div>
        <Button variant="primary" icon={Upload} onClick={() => onNavTo('sub-upload')}>
          새 문서 분석
        </Button>
      </header>

      {hero ? (
        <section className={`urgent ${heroHot ? 'urgent-hot' : ''}`} aria-labelledby="urgent-title">
          <div className="urgent-date">
            {heroDateOk ? (
              <>
                <span className="urgent-month">{heroDate.getMonth() + 1}월</span>
                <span className="urgent-day">{heroDate.getDate()}</span>
                <span className="urgent-dow">{DOW[heroDate.getDay()]}요일</span>
              </>
            ) : (
              <span className="urgent-dow">날짜 미정</span>
            )}
          </div>
          <div className="urgent-body">
            <div className={`urgent-dday ${heroHot ? 'urgent-dday-hot' : ''}`}>
              {formatDeadline(hero.deadlineDate)}
            </div>
            <h3 id="urgent-title" className="urgent-title">{hero.title}</h3>
            <p className="urgent-msg">
              {hero.total === 0 ? '이 서류에는 준비물이 없어요.'
                : heroMissing === 0 ? '준비물을 모두 챙겼어요.'
                  : `서류 ${heroMissing}개를 더 준비해주세요.`}
            </p>
            {hero.total > 0 && <ProgressBar value={heroDone} total={hero.total} />}
            {hero.checks.length > 0 && (
              <ul className="urgent-checks">
                {hero.checks.slice(0, 4).map((c, i) => (
                  <li key={`${hero.doc_id}-${c.l}-${i}`} className="prep-item">
                    <span className={`prep-box ${c.done ? 'prep-box-on' : ''}`}>
                      {c.done && <CheckCircle size={12} />}
                    </span>
                    <span className={`prep-name ${c.done ? 'prep-name-done' : ''}`}>{c.l}</span>
                    {!c.done && <span className="prep-need">준비 필요</span>}
                  </li>
                ))}
              </ul>
            )}
            {hero.checks.length > 4 && (
              <p className="t-caption urgent-more">외 {hero.checks.length - 4}개</p>
            )}
            <Button variant="primary" size="sm" onClick={() => onNavTo('doc-detail', null, hero)}>
              이 서류 열기
            </Button>
          </div>
        </section>
      ) : (
        <section className="urgent urgent-empty">
          <h3 className="urgent-title">오늘은 챙길 마감이 없어요</h3>
          <p className="urgent-msg">문서를 올리면 마감일과 준비 서류를 여기에 올려 둡니다.</p>
          <Button variant="primary" icon={Upload} onClick={() => onNavTo('sub-upload')}>
            문서 업로드
          </Button>
        </section>
      )}

      <p className="dash-tip">
        <Sparkle size={16} />
        <span>{tip}</span>
      </p>
      {docs.length === 0 && (
        <section className="starter" aria-labelledby="starter-title">
          <h3 id="starter-title" className="starter-title">올리면 이렇게 정리해 드려요</h3>
          <div className="starter-grid">
            <div className="starter-item">
              <Calendar size={22} />
              <div className="starter-name">마감일을 뽑아냅니다</div>
              <p className="starter-desc">공고문 본문에 흩어진 날짜를 찾아 D-day로 바꿔 둡니다.</p>
            </div>
            <div className="starter-item">
              <ListCheck size={22} />
              <div className="starter-name">준비 서류를 체크리스트로</div>
              <p className="starter-desc">어디서 떼는 서류인지까지 함께 적어 둡니다.</p>
            </div>
            <div className="starter-item">
              <Bell size={22} />
              <div className="starter-name">마감 전에 알립니다</div>
              <p className="starter-desc">D-7 · D-3 · D-1에, 앱을 열어두지 않아도 도착합니다.</p>
            </div>
          </div>
        </section>
      )}


      {upcoming.length > 0 && (
        <section className="next-block" aria-labelledby="next-title">
          <div className="next-head">
            <h3 id="next-title" className="next-title">그다음 마감</h3>
            <button type="button" className="card-link" onClick={() => onNavTo('sub-schedule')}>
              일정 전체 <ChevronRight size={14} />
            </button>
          </div>
          {upcoming.slice(0, 3).map((d) => {
            const dt = new Date(d.deadlineDate);
            const hot = deadlineTone(d.deadlineDate) === 'urgent';
            const dateOk = !isNaN(dt.getTime());
            return (
              <button
                key={d.doc_id}
                type="button"
                className="sched-row"
                onClick={() => onNavTo('doc-detail', null, d)}
              >
                <span className={`sched-date ${hot ? 'sched-date-urgent' : ''}`}>
                  <span className="sched-date-m">{dateOk ? `${dt.getMonth() + 1}월` : '—'}</span>
                  <span className="sched-date-d">{dateOk ? dt.getDate() : ''}</span>
                </span>
                <span className="sched-body">
                  <span className="sched-title">{d.title}</span>
                  <span className="t-caption">{prepCaption(d)}</span>
                </span>
                <span className={`sched-dday ${hot ? 'sched-dday-urgent' : ''}`}>
                  {formatDeadline(d.deadlineDate)}
                </span>
              </button>
            );
          })}
          {upcoming.length > 3 && (
            <div className="sched-more t-caption">외 {upcoming.length - 3}건이 더 있어요</div>
          )}
        </section>
      )}

      {recentDocs.length > 0 && (
        <section className="next-block" aria-labelledby="recent-title">
          <div className="next-head">
            <h3 id="recent-title" className="next-title">최근 서류</h3>
            <button type="button" className="card-link" onClick={() => onNavTo('sub-ongoing')}>
              진행 중 문서 <ChevronRight size={14} />
            </button>
          </div>
          {recentDocs.map((d) => {
            const dt = d.deadlineDate ? new Date(d.deadlineDate) : null;
            const dateOk = dt && !isNaN(dt.getTime());
            const tone = deadlineTone(d.deadlineDate);
            return (
              <button
                key={d.doc_id}
                type="button"
                className="sched-row"
                onClick={() => onNavTo('doc-detail', null, d)}
              >
                <span className={`sched-date ${tone === 'urgent' ? 'sched-date-urgent' : ''} ${tone === 'past' ? 'sched-date-passed' : ''}`}>
                  <span className="sched-date-m">{dateOk ? `${dt.getMonth() + 1}월` : '—'}</span>
                  <span className="sched-date-d">{dateOk ? dt.getDate() : ''}</span>
                </span>
                <span className="sched-body">
                  <span className="sched-title">{d.title}</span>
                  <span className="t-caption">{prepCaption(d)}</span>
                </span>
                <span className={`sched-dday ${tone === 'urgent' ? 'sched-dday-urgent' : ''} ${tone === 'past' || tone === 'none' ? 'sched-dday-passed' : ''}`}>
                  {formatDeadline(d.deadlineDate)}
                </span>
              </button>
            );
          })}
          {analyzed.length > 3 && (
            <div className="sched-more t-caption">외 {analyzed.length - 3}건이 더 있어요</div>
          )}
        </section>
      )}
    </div>
  );
}
