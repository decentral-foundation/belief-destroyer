async function json(res) {
  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: res.statusText }));
    throw new Error(err.error || res.statusText);
  }
  return res.json();
}

export const api = {
  getSets: () => fetch('/api/sets').then(json),
  createSet: (name, repsRequired) =>
    fetch('/api/sets', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name, repsRequired }) }).then(json),
  deleteSet: (id) => fetch(`/api/sets/${id}`, { method: 'DELETE' }),
  addBelief: (setId, limitingBelief, empoweringReframe) =>
    fetch(`/api/sets/${setId}/beliefs`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ limitingBelief, empoweringReframe }) }).then(json),
  deleteBelief: (id) => fetch(`/api/beliefs/${id}`, { method: 'DELETE' }),
  submitRep: (beliefId, typedText) =>
    fetch(`/api/beliefs/${beliefId}/reps`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ typedText }) }).then(json),
  getMe: () => fetch('/api/auth/me').then(json),
  logout: () => fetch('/api/auth/logout', { method: 'POST' }).then(json),
};
