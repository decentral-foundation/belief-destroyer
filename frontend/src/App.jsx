import { useState, useEffect } from 'react';
import { api } from './api';
import WelcomeScreen from './components/WelcomeScreen';
import SetupView from './components/SetupView';
import PracticeView from './components/PracticeView';

export default function App() {
  const [showWelcome, setShowWelcome] = useState(true);
  const [view, setView] = useState('practice'); // 'practice' | 'setup'
  const [sets, setSets] = useState([]);
  const [user, setUser] = useState(null);

  useEffect(() => {
    api.getSets().then(setSets).catch(() => {});
    api.getMe().then(setUser).catch(() => setUser(null));
  }, []);

  async function handleCreateSet(name, repsRequired, beliefPairs) {
    const newSet = await api.createSet(name, repsRequired);
    for (const { limiting, reframe } of beliefPairs) {
      await api.addBelief(newSet.id, limiting, reframe);
    }
    const fresh = await api.getSets();
    setSets(fresh);
    setView('practice');
  }

  async function handleRep(beliefId, typedText) {
    const result = await api.submitRep(beliefId, typedText);
    setSets(prev => prev.map(s => ({
      ...s,
      status: result.setCompleted && s.beliefs.some(b => b.id === beliefId) ? 'completed' : s.status,
      beliefs: s.beliefs.map(b => b.id === beliefId ? result.belief : b),
    })));
    return result;
  }

  async function handleLogout() {
    await api.logout();
    setUser(null);
  }

  if (showWelcome) return <WelcomeScreen onEnter={() => setShowWelcome(false)} />;

  const completedSets = sets.filter(s => s.status === 'completed');
  const activeSet = sets.find(s => s.status === 'active') ?? null;

  const totalCleared = sets.flatMap(s => s.beliefs).filter(b => b.status === 'cleared').length;
  const totalBeliefs = sets.flatMap(s => s.beliefs).length;

  return (
    <div className="app">
      <header className="app-header">
        <div className="header-inner">
          <div className="header-left">
            <h1>Belief Destroyer</h1>
            <p className="tagline">Show up. Type it. Clear it.</p>
          </div>
          <div className="header-right">
            {totalBeliefs > 0 && (
              <div className="stats">
                <div className="stat">
                  <span className="stat-num">{totalCleared}</span>
                  <span className="stat-label">Cleared</span>
                </div>
                <div className="stat">
                  <span className="stat-num">{totalBeliefs}</span>
                  <span className="stat-label">Total</span>
                </div>
              </div>
            )}
            {user ? (
              <div className="user-info">
                {user.picture && <img className="avatar" src={user.picture} alt="" />}
                <span className="user-name">{user.name}</span>
                <button className="btn btn-ghost btn-sm" onClick={handleLogout}>Sign out</button>
              </div>
            ) : (
              <a className="btn-google" href="/auth/google">Sign in with Google</a>
            )}
          </div>
        </div>
        <div className="header-tabs">
          <button className={`tab ${view === 'practice' ? 'tab-active' : ''}`} onClick={() => setView('practice')}>Practice</button>
          <button className={`tab ${view === 'setup' ? 'tab-active' : ''}`} onClick={() => setView('setup')}>New Set</button>
        </div>
      </header>

      <main className="main">
        {view === 'setup' ? (
          <SetupView onCreated={handleCreateSet} />
        ) : (
          <PracticeView
            activeSet={activeSet}
            completedSets={completedSets}
            onRep={handleRep}
            onNewSet={() => setView('setup')}
          />
        )}
      </main>
    </div>
  );
}
