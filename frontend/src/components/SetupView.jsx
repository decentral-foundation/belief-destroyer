import { useState } from 'react';

const REP_OPTIONS = [5, 10, 20, 50];
const EMPTY_PAIR = () => ({ limiting: '', reframe: '' });

export default function SetupView({ onCreated }) {
  const [name, setName] = useState('');
  const [reps, setReps] = useState(10);
  const [pairs, setPairs] = useState([EMPTY_PAIR()]);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  function updatePair(i, field, value) {
    setPairs(prev => prev.map((p, idx) => idx === i ? { ...p, [field]: value } : p));
  }

  function addPair() {
    setPairs(prev => [...prev, EMPTY_PAIR()]);
  }

  function removePair(i) {
    setPairs(prev => prev.filter((_, idx) => idx !== i));
  }

  async function handleSubmit(e) {
    e.preventDefault();
    if (!name.trim()) return setError('Give this set a name.');
    const filled = pairs.filter(p => p.limiting.trim() && p.reframe.trim());
    if (!filled.length) return setError('Add at least one belief pair.');
    setError('');
    setSubmitting(true);
    try {
      await onCreated(name.trim(), reps, filled.map(p => ({ limiting: p.limiting.trim(), reframe: p.reframe.trim() })));
    } catch (err) {
      setError(err.message || 'Something went wrong.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form className="setup-card" onSubmit={handleSubmit}>
      <div className="setup-header">
        <div>
          <h2>Create a Belief Set</h2>
          <p className="setup-sub">Group related beliefs together and practice them as a set.</p>
        </div>
      </div>

      <div>
        <input
          className="text-input"
          placeholder="Set name (e.g. Confidence, Career, Relationships)"
          value={name}
          onChange={e => setName(e.target.value)}
          disabled={submitting}
        />
      </div>

      <div className="rep-picker">
        <label>Reps per belief</label>
        <div className="rep-options">
          {REP_OPTIONS.map(n => (
            <button
              key={n}
              type="button"
              className={`rep-opt ${reps === n ? 'selected' : ''}`}
              onClick={() => setReps(n)}
              disabled={submitting}
            >
              {n}
            </button>
          ))}
        </div>
        <p className="setup-hint">You'll type each reframe this many times to clear it.</p>
      </div>

      <div className="belief-rows">
        {pairs.map((pair, i) => (
          <div key={i} className="belief-row">
            <div className="row-num">{i + 1}</div>
            <div className="row-fields">
              <input
                className="text-input limiting"
                placeholder="Limiting belief (e.g. I'm not good enough)"
                value={pair.limiting}
                onChange={e => updatePair(i, 'limiting', e.target.value)}
                disabled={submitting}
              />
              <input
                className="text-input reframe"
                placeholder="Empowering reframe (e.g. I am capable and growing every day)"
                value={pair.reframe}
                onChange={e => updatePair(i, 'reframe', e.target.value)}
                disabled={submitting}
              />
            </div>
            {pairs.length > 1 && (
              <button type="button" className="btn-remove" onClick={() => removePair(i)} disabled={submitting}>×</button>
            )}
          </div>
        ))}
      </div>

      <button type="button" className="btn-add-row" onClick={addPair} disabled={submitting}>
        + Add another belief
      </button>

      {error && <p className="form-error">{error}</p>}

      <button type="submit" className="btn btn-primary" disabled={submitting}>
        {submitting ? 'Creating…' : 'Start Practice'}
      </button>
    </form>
  );
}
