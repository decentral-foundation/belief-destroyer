const express = require('express');
const session = require('express-session');
const passport = require('passport');
const GoogleStrategy = require('passport-google-oauth20').Strategy;
const { v4: uuidv4 } = require('uuid');

const app = express();
const PORT = process.env.PORT || 7575;
const FRONTEND_URL = process.env.FRONTEND_URL || 'http://localhost:5173';

// sessionId -> { sets: BeliefSet[], beliefs: { [id]: Belief } }
// BeliefSet: { id, name, repsRequired, status, createdAt, completedAt, beliefIds }
// Belief:    { id, setId, limitingBelief, empoweringReframe, reps: Rep[], status }
// Rep:       { typedText, accuracy, timestamp }
const store = new Map();

app.use(express.json());
app.use(session({
  secret: process.env.SESSION_SECRET || 'belief-destroyer-dev-secret',
  resave: false,
  saveUninitialized: true,
  cookie: { secure: false, httpOnly: true, maxAge: 30 * 24 * 60 * 60 * 1000, sameSite: 'lax' }
}));

if (process.env.GOOGLE_CLIENT_ID) {
  passport.use(new GoogleStrategy({
    clientID: process.env.GOOGLE_CLIENT_ID,
    clientSecret: process.env.GOOGLE_CLIENT_SECRET,
    callbackURL: process.env.GOOGLE_CALLBACK_URL || 'http://localhost:7575/auth/google/callback',
  }, (accessToken, refreshToken, profile, done) => {
    done(null, {
      id: profile.id,
      name: profile.displayName,
      email: profile.emails[0].value,
      picture: profile.photos?.[0]?.value,
    });
  }));
}

passport.serializeUser((user, done) => done(null, user));
passport.deserializeUser((user, done) => done(null, user));

app.use(passport.initialize());
app.use(passport.session());

// ── Helpers ───────────────────────────────────────────────────────────────────

function getUserData(req) {
  if (!store.has(req.sessionID)) store.set(req.sessionID, { sets: [], beliefs: {} });
  return store.get(req.sessionID);
}

function levenshtein(a, b) {
  const m = a.length, n = b.length;
  const dp = Array.from({ length: m + 1 }, (_, i) =>
    Array.from({ length: n + 1 }, (_, j) => i === 0 ? j : j === 0 ? i : 0)
  );
  for (let i = 1; i <= m; i++)
    for (let j = 1; j <= n; j++)
      dp[i][j] = a[i-1] === b[j-1] ? dp[i-1][j-1] : 1 + Math.min(dp[i-1][j], dp[i][j-1], dp[i-1][j-1]);
  return dp[m][n];
}

function calcAccuracy(typed, target) {
  const a = target.toLowerCase().trim();
  const b = typed.toLowerCase().trim();
  if (!a) return 0;
  return +Math.max(0, 1 - levenshtein(a, b) / Math.max(a.length, b.length)).toFixed(3);
}

function serializeBelief(belief, repsRequired) {
  const validReps = belief.reps.length;
  return {
    id: belief.id,
    setId: belief.setId,
    limitingBelief: belief.limitingBelief,
    empoweringReframe: belief.empoweringReframe,
    repsCompleted: validReps,
    repsRequired,
    status: belief.status,
    lastRep: belief.reps.at(-1)?.timestamp ?? null,
  };
}

function serializeSet(set, beliefs) {
  return {
    id: set.id,
    name: set.name,
    repsRequired: set.repsRequired,
    status: set.status,
    createdAt: set.createdAt,
    completedAt: set.completedAt ?? null,
    beliefs: set.beliefIds.map(id => beliefs[id]).filter(Boolean).map(b => serializeBelief(b, set.repsRequired)),
  };
}

// ── Auth ──────────────────────────────────────────────────────────────────────

app.get('/auth/google', (req, res, next) => {
  if (!process.env.GOOGLE_CLIENT_ID) return res.status(501).json({ error: 'Google auth not configured' });
  passport.authenticate('google', { scope: ['profile', 'email'] })(req, res, next);
});

app.get('/auth/google/callback', (req, res, next) => {
  passport.authenticate('google', { failureRedirect: `${FRONTEND_URL}?error=auth_failed`, keepSessionInfo: true })(req, res, next);
}, (req, res) => res.redirect(FRONTEND_URL));

app.get('/api/auth/me', (req, res) => {
  if (req.user) return res.json(req.user);
  res.status(401).json({ error: 'Not authenticated' });
});

app.post('/api/auth/logout', (req, res) => {
  req.logout(err => {
    if (err) return res.status(500).json({ error: 'Logout failed' });
    res.json({ ok: true });
  });
});

// ── Sets ──────────────────────────────────────────────────────────────────────

app.get('/api/sets', (req, res) => {
  const { sets, beliefs } = getUserData(req);
  res.json(sets.map(s => serializeSet(s, beliefs)));
});

app.post('/api/sets', (req, res) => {
  const { name, repsRequired = 10 } = req.body;
  if (!name?.trim()) return res.status(400).json({ error: 'Set name is required' });

  const { sets } = getUserData(req);
  const set = {
    id: uuidv4(),
    name: name.trim(),
    repsRequired: Math.max(1, Math.min(50, Number(repsRequired) || 10)),
    status: 'active',
    createdAt: new Date().toISOString(),
    completedAt: null,
    beliefIds: [],
  };
  sets.push(set);
  res.status(201).json(serializeSet(set, {}));
});

app.delete('/api/sets/:id', (req, res) => {
  const data = getUserData(req);
  const idx = data.sets.findIndex(s => s.id === req.params.id);
  if (idx === -1) return res.status(404).json({ error: 'Set not found' });
  const [set] = data.sets.splice(idx, 1);
  set.beliefIds.forEach(id => delete data.beliefs[id]);
  res.status(204).send();
});

// ── Beliefs ───────────────────────────────────────────────────────────────────

app.post('/api/sets/:id/beliefs', (req, res) => {
  const { sets, beliefs } = getUserData(req);
  const set = sets.find(s => s.id === req.params.id);
  if (!set) return res.status(404).json({ error: 'Set not found' });

  const { limitingBelief, empoweringReframe } = req.body;
  if (!limitingBelief?.trim() || !empoweringReframe?.trim())
    return res.status(400).json({ error: 'Both limitingBelief and empoweringReframe are required' });

  const belief = {
    id: uuidv4(),
    setId: set.id,
    limitingBelief: limitingBelief.trim(),
    empoweringReframe: empoweringReframe.trim(),
    reps: [],
    status: 'active',
  };
  beliefs[belief.id] = belief;
  set.beliefIds.push(belief.id);
  res.status(201).json(serializeBelief(belief, set.repsRequired));
});

app.delete('/api/beliefs/:id', (req, res) => {
  const { sets, beliefs } = getUserData(req);
  const belief = beliefs[req.params.id];
  if (!belief) return res.status(404).json({ error: 'Belief not found' });
  const set = sets.find(s => s.id === belief.setId);
  if (set) set.beliefIds = set.beliefIds.filter(id => id !== req.params.id);
  delete beliefs[req.params.id];
  res.status(204).send();
});

// ── Reps ──────────────────────────────────────────────────────────────────────

app.post('/api/beliefs/:id/reps', (req, res) => {
  const { sets, beliefs } = getUserData(req);
  const belief = beliefs[req.params.id];
  if (!belief) return res.status(404).json({ error: 'Belief not found' });

  const { typedText } = req.body;
  if (!typedText?.trim()) return res.status(400).json({ error: 'typedText is required' });

  const set = sets.find(s => s.id === belief.setId);
  const repsRequired = set?.repsRequired ?? 10;

  const accuracy = calcAccuracy(typedText, belief.empoweringReframe);
  belief.reps.push({ typedText: typedText.trim(), accuracy, timestamp: new Date().toISOString() });

  const validReps = belief.reps.length;
  if (validReps >= repsRequired && belief.status !== 'cleared') {
    belief.status = 'cleared';
    if (set && set.beliefIds.every(id => beliefs[id]?.status === 'cleared')) {
      set.status = 'completed';
      set.completedAt = new Date().toISOString();
    }
  }

  res.json({
    rep: { accuracy, timestamp: belief.reps.at(-1).timestamp },
    belief: serializeBelief(belief, repsRequired),
    setCompleted: set?.status === 'completed' ?? false,
  });
});

// ── Export ────────────────────────────────────────────────────────────────────

app.get('/api/sets/export', (req, res) => {
  if (!req.user) return res.status(401).json({ error: 'Login required to export' });
  const { sets, beliefs } = getUserData(req);
  const escape = s => `"${(s || '').replace(/"/g, '""')}"`;
  const rows = [['Set', 'Limiting Belief', 'Empowering Reframe', 'Reps Completed', 'Reps Required', 'Status'].map(escape)];
  for (const set of sets)
    for (const id of set.beliefIds) {
      const b = beliefs[id];
      if (!b) continue;
      rows.push([set.name, b.limitingBelief, b.empoweringReframe, b.reps.filter(r => r.accuracy >= 0.75).length, set.repsRequired, b.status].map(escape));
    }
  res.setHeader('Content-Type', 'text/csv');
  res.setHeader('Content-Disposition', 'attachment; filename="beliefs.csv"');
  res.send(rows.map(r => r.join(',')).join('\n'));
});

app.listen(PORT, () => console.log(`Backend running at http://localhost:${PORT}`));
