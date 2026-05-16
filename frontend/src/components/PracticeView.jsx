import { useState } from 'react';

function ProgressRing({ cleared, total }) {
  const r = 22;
  const circ = 2 * Math.PI * r;
  const pct = total > 0 ? cleared / total : 0;
  return (
    <div className="set-progress-ring">
      <svg className="ring-svg" viewBox="0 0 54 54">
        <circle cx="27" cy="27" r={r} fill="none" stroke="var(--surface-alt)" strokeWidth="5" />
        <circle
          cx="27" cy="27" r={r}
          fill="none"
          stroke={pct === 1 ? 'var(--success)' : 'var(--accent)'}
          strokeWidth="5"
          strokeLinecap="round"
          strokeDasharray={circ}
          strokeDashoffset={circ * (1 - pct)}
          transform="rotate(-90 27 27)"
          style={{ transition: 'stroke-dashoffset .5s cubic-bezier(.4,0,.2,1)' }}
        />
      </svg>
      <div className="ring-label">{cleared}/{total}</div>
    </div>
  );
}

function TypingCard({ belief, repsRequired, onRep }) {
  const [text, setText] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const cleared = belief.status === 'cleared';
  const pct = Math.min(1, belief.repsCompleted / repsRequired);
  const strikeStr = `${Math.round(pct * 100)}%`;

  async function handleSubmit(e) {
    e.preventDefault();
    if (!text.trim() || submitting || cleared) return;
    setSubmitting(true);
    try {
      await onRep(belief.id, text.trim());
      setText('');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className={`typing-card ${cleared ? 'card-cleared' : ''}`}>
      <div className="card-progress-bar">
        <div className="card-progress-fill" style={{ width: `${pct * 100}%` }} />
      </div>

      <div className="card-body">
        <div className="limiting-wrap">
          <span className="limiting-label">Limiting belief</span>
          <span className="limiting-text" style={{ '--strike': strikeStr }}>
            {belief.limitingBelief}
          </span>
        </div>
        <div className="rep-counter">
          <span className={`rep-count ${cleared ? 'rep-done' : ''}`}>
            {belief.repsCompleted}/{repsRequired}
          </span>
          <span className="rep-label">reps</span>
        </div>
      </div>

      {cleared ? (
        <div className="cleared-reframe">
          <span className="cleared-label">Cleared</span>
          <p className="cleared-text">{belief.empoweringReframe}</p>
        </div>
      ) : (
        <form className="typing-form" onSubmit={handleSubmit}>
          <span className="type-label">Type the reframe</span>
          <textarea
            className="type-input"
            rows={2}
            placeholder={belief.empoweringReframe}
            value={text}
            onChange={e => setText(e.target.value)}
            disabled={submitting}
            onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); handleSubmit(e); } }}
          />
          <button
            type="submit"
            className="btn-rep"
            disabled={!text.trim() || submitting}
          >
            Submit rep
          </button>
        </form>
      )}
    </div>
  );
}

export default function PracticeView({ activeSet, completedSets, onRep, onNewSet }) {
  if (!activeSet) {
    return (
      <div className="practice-empty">
        <div className="no-active">
          <p>No active belief set.</p>
          <button className="btn btn-primary" onClick={onNewSet}>Create your first set</button>
        </div>
        {completedSets.length > 0 && (
          <div className="completed-sets">
            <h3>Completed</h3>
            {completedSets.map(s => (
              <div key={s.id} className="completed-set-row">
                <span>{s.name}</span>
                <span className="completed-tag">✓ {s.beliefs.length} beliefs cleared</span>
              </div>
            ))}
          </div>
        )}
      </div>
    );
  }

  const cleared = activeSet.beliefs.filter(b => b.status === 'cleared').length;
  const total = activeSet.beliefs.length;
  const setDone = activeSet.status === 'completed';

  return (
    <div className="practice-view">
      <div className="set-header">
        <div>
          <div className="set-name">{activeSet.name}</div>
          <div className="set-meta">{activeSet.repsRequired} reps per belief · {cleared}/{total} cleared</div>
        </div>
        <ProgressRing cleared={cleared} total={total} />
      </div>

      {setDone && (
        <div className="set-complete-banner">
          <p>All beliefs cleared! Great work.</p>
          <button className="btn btn-primary" onClick={onNewSet}>Start a new set</button>
        </div>
      )}

      <div className="belief-cards">
        {activeSet.beliefs.map(b => (
          <TypingCard
            key={b.id}
            belief={b}
            repsRequired={activeSet.repsRequired}
            onRep={onRep}
          />
        ))}
      </div>

      {completedSets.length > 0 && (
        <div className="completed-sets below">
          <h3>Previously completed</h3>
          {completedSets.map(s => (
            <div key={s.id} className="completed-set-row">
              <span>{s.name}</span>
              <span className="completed-tag">✓ {s.beliefs.length} beliefs cleared</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
