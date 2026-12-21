import { useEffect, useRef, useState } from 'react';
import { useApp } from '../state/AppContext.jsx';
import { api } from '../lib/api.js';
import { inr, SP_COLORS, SP_ICONS } from '../lib/format.js';
import { Modal } from '../components/ui.jsx';

const loadLocalSplit = () => {
  try {
    const d = JSON.parse(localStorage.getItem('niv_split') || 'null');
    if (d && Array.isArray(d.members) && Array.isArray(d.bills)) {
      return { members: d.members, bills: d.bills, settled: Array.isArray(d.settled) ? d.settled : [] };
    }
  } catch { /* ignore */ }
  return { members: [], bills: [], settled: [] };
};

export default function Split() {
  const { user, token, lastEvent, showToast } = useApp();
  const [sp, setSp] = useState(loadLocalSplit);
  const spRef = useRef(sp);
  spRef.current = sp;
  const saveTimer = useRef(null);
  const lastSaveAt = useRef(0);
  const [memberModal, setMemberModal] = useState(false);
  const [memberName, setMemberName] = useState('');
  const [billModal, setBillModal] = useState(null);
  const [billErr, setBillErr] = useState('');

  useEffect(() => {
    window.scrollTo(0, 0);
    return () => clearTimeout(saveTimer.current);
  }, []);

  const applyServer = (data) => {
    if (!data || !Array.isArray(data.members) || !Array.isArray(data.bills)) return;
    const sig = JSON.stringify(data);
    if (sig === JSON.stringify(spRef.current)) return;
    const next = { members: data.members, bills: data.bills, settled: Array.isArray(data.settled) ? data.settled : [] };
    spRef.current = next;
    setSp(next);
    try { localStorage.setItem('niv_split', sig); } catch { /* ignore */ }
  };

  const persist = (next) => {
    spRef.current = next;
    setSp(next);
    try { localStorage.setItem('niv_split', JSON.stringify(next)); } catch { /* ignore */ }
    if (!token) return;
    lastSaveAt.current = Date.now();
    clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(async () => {
      try {
        await api('/api/tenant/split', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ data: spRef.current }) });
      } catch {
        showToast('Could not back up split data yet.');
      }
    }, 350);
  };

  useEffect(() => {
    if (!token) return undefined;
    let active = true;
    api('/api/tenant/split')
      .then((r) => { if (active && Date.now() - lastSaveAt.current > 1500) applyServer(r.data); })
      .catch(() => {});
    return () => { active = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  useEffect(() => {
    if (!lastEvent || lastEvent.kind !== 'split' || lastEvent.userId !== user?.id) return;
    if (Date.now() - lastSaveAt.current < 1500) return;
    api('/api/tenant/split').then((r) => applyServer(r.data)).catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lastEvent]);

  const addMember = () => {
    const name = memberName.trim();
    if (!name) return;
    const next = { ...spRef.current, members: [...spRef.current.members, { id: Date.now(), name }] };
    persist(next);
    setMemberName('');
    setMemberModal(false);
  };

  const removeMember = (id) => {
    const cur = spRef.current;
    persist({
      members: cur.members.filter((m) => m.id !== id),
      bills: cur.bills.map((b) => ({ ...b, splitAmong: (b.splitAmong || []).filter((x) => x !== id) })),
      settled: (cur.settled || []).filter((s) => s.fromId !== id && s.toId !== id),
    });
  };

  const openBillModal = () => {
    const members = spRef.current.members;
    if (!members.length) { showToast('Add roommates first'); return; }
    setBillErr('');
    setBillModal({ title: '', amount: '', paidBy: members[0].id, splitAmong: members.map((m) => m.id) });
  };

  const addBill = () => {
    if (!billModal) return;
    const title = billModal.title.trim();
    const amount = parseFloat(billModal.amount);
    if (!title) { setBillErr('Enter a bill name.'); return; }
    if (!amount || amount <= 0) { setBillErr('Enter a valid amount.'); return; }
    const splitAmong = billModal.splitAmong.length ? billModal.splitAmong : spRef.current.members.map((m) => m.id);
    const cur = spRef.current;
    persist({ ...cur, bills: [...cur.bills, { id: Date.now(), title, amount, paidBy: billModal.paidBy, splitAmong }] });
    setBillModal(null);
  };

  const removeBill = (id) => {
    const cur = spRef.current;
    persist({ ...cur, bills: cur.bills.filter((b) => b.id !== id) });
  };

  const resetSplit = () => {
    if (!window.confirm('Reset all split data?')) return;
    persist({ members: [], bills: [], settled: [] });
  };

  const markSettled = (s) => {
    const cur = spRef.current;
    const prev = Array.isArray(cur.settled) ? cur.settled : [];
    persist({
      ...cur,
      settled: [...prev, { id: Date.now(), fromId: s.fromId, toId: s.toId, amount: s.amount, at: new Date().toISOString() }],
    });
    showToast(`${inr(s.amount)} marked as paid`);
  };

  const { members, bills } = sp;
  const settled = Array.isArray(sp.settled) ? sp.settled : [];
  const totalAmt = bills.reduce((s, b) => s + (+b.amount || 0), 0);
  const owes = {};
  const paid = {};
  members.forEach((m) => { owes[m.id] = 0; paid[m.id] = 0; });
  bills.forEach((b) => {
    const ids = b.splitAmong && b.splitAmong.length ? b.splitAmong : members.map((m) => m.id);
    const n = ids.length || 1;
    ids.forEach((mid) => { owes[mid] = (owes[mid] || 0) + b.amount / n; });
    if (b.paidBy) paid[b.paidBy] = (paid[b.paidBy] || 0) + b.amount;
  });
  const net = {};
  members.forEach((m) => { net[m.id] = (paid[m.id] || 0) - (owes[m.id] || 0); });
  settled.forEach((s) => {
    const amt = +s.amount || 0;
    if (net[s.fromId] != null) net[s.fromId] += amt;
    if (net[s.toId] != null) net[s.toId] -= amt;
  });

  const dAmt = members.filter((m) => net[m.id] < -1).map((m) => ({ ...m, left: -net[m.id] }));
  const cAmt = members.filter((m) => net[m.id] > 1).map((m) => ({ ...m, left: net[m.id] }));
  const settles = [];
  let di = 0;
  let ci = 0;
  while (di < dAmt.length && ci < cAmt.length) {
    const amt = Math.min(dAmt[di].left, cAmt[ci].left);
    settles.push({ from: dAmt[di].name, to: cAmt[ci].name, fromId: dAmt[di].id, toId: cAmt[ci].id, amount: amt });
    dAmt[di].left -= amt;
    cAmt[ci].left -= amt;
    if (dAmt[di].left < 1) di++;
    if (cAmt[ci].left < 1) ci++;
  }

  return (
    <div id="view-split" className="view active">
      <div className="split-hdr">
        <div className="hdr-inner">
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 18 }}>
            <div>
              <div className="split-title">💸 Rent Splitter</div>
              <div className="split-sub">Split bills fairly among roommates</div>
            </div>
            <button type="button" className="hdr-capsule" onClick={resetSplit}>Reset</button>
          </div>
          <div className="sp-total-box">
            <div className="sp-total-amt" id="sp-grand-total">{inr(totalAmt)}</div>
            <div className="sp-total-lbl">Total monthly bills · <span>{members.length}</span> members</div>
          </div>
        </div>
      </div>

      <div className="sp-grid">
        <div>
          <div className="sp-section-hdr">Roommates</div>
          <div className="sp-card">
            <div className="sp-card-hdr">
              <div className="sp-card-ttl">{members.length} people</div>
              <button type="button" className="sp-card-add" onClick={() => setMemberModal(true)}>+ Add</button>
            </div>
            {!members.length ? <div className="sp-empty">No roommates yet. Add people to start splitting.</div> : members.map((m, i) => (
              <div className="sp-member" key={m.id}>
                <div className="sp-dot" style={{ background: SP_COLORS[i % SP_COLORS.length] }}>{m.name.charAt(0).toUpperCase()}</div>
                <div className="sp-member-name">{m.name}</div>
                <div className="sp-member-amt" style={{ color: net[m.id] >= 0 ? 'var(--ok)' : 'var(--err)' }}>
                  {net[m.id] >= 0 ? '+' : '-'}{inr(Math.abs(net[m.id]))}
                </div>
                <button type="button" className="sp-member-del" onClick={() => removeMember(m.id)} aria-label={`Remove ${m.name}`}>✕</button>
              </div>
            ))}
          </div>

          <div className="sp-section-hdr">Bills this month</div>
          <div className="sp-card">
            <div className="sp-card-hdr">
              <div className="sp-card-ttl">{bills.length} bills</div>
              <button type="button" className="sp-card-add" onClick={openBillModal}>+ Add bill</button>
            </div>
            {!bills.length ? <div className="sp-empty">No bills yet. Add rent, electricity, WiFi…</div> : bills.map((b) => {
              const cat = Object.keys(SP_ICONS).find((k) => b.title.toLowerCase().includes(k.toLowerCase())) || 'Other';
              const payer = members.find((m) => m.id === b.paidBy);
              return (
                <div className="sp-bill" key={b.id}>
                  <div className="sp-bill-ico">{SP_ICONS[cat] || '📋'}</div>
                  <div className="sp-bill-info">
                    <div className="sp-bill-ttl">{b.title}</div>
                    <div className="sp-bill-sub">Paid by {payer?.name || '?'} · split {(b.splitAmong && b.splitAmong.length) || members.length} ways</div>
                  </div>
                  <div className="sp-bill-amt">{inr(b.amount)}</div>
                  <button type="button" className="sp-bill-del" onClick={() => removeBill(b.id)} aria-label={`Remove ${b.title}`}>✕</button>
                </div>
              );
            })}
          </div>
        </div>

        <div>
          {settles.length === 0 && bills.length > 0 && members.length > 0 && (
            <>
              <div className="sp-section-hdr">Who owes whom</div>
              <div className="sp-card" style={{ padding: '18px 16px', textAlign: 'center', fontSize: 13, color: 'var(--ok)', fontWeight: 600 }}>
                ✓ All settled — no one owes anything.
              </div>
            </>
          )}

          {settles.length > 0 && (
            <>
              <div className="sp-section-hdr">Who owes whom</div>
              <div>
                {settles.map((s, i) => (
                  <div className="settle-card" key={i}>
                    <div style={{ fontSize: 20 }}>💸</div>
                    <div className="settle-text">{s.from} owes {s.to}</div>
                    <div className="settle-amt">{inr(s.amount)}</div>
                    <button type="button" className="settle-done-btn" onClick={() => markSettled(s)}>Done ✓</button>
                  </div>
                ))}
              </div>
            </>
          )}

          {bills.length > 0 && members.length > 0 && (
            <>
              <div className="sp-section-hdr">Per-person breakdown</div>
              <div className="sp-card">
                {members.map((m, i) => (
                  <div className="sp-member" key={m.id}>
                    <div className="sp-dot" style={{ background: SP_COLORS[i % SP_COLORS.length] }}>{m.name.charAt(0).toUpperCase()}</div>
                    <div className="sp-member-name">{m.name}</div>
                    <div className="sp-member-amt">{inr(owes[m.id] || 0)}/mo</div>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      </div>

      <div style={{ height: 30 }} />

      {memberModal && (
        <Modal onClose={() => setMemberModal(false)}>
          <div className="d-handle" />
          <div className="modal-ttl">Add roommate</div>
          <div className="f-group">
            <div className="f-label">Roommate name</div>
            <input
              className="f-input" placeholder="e.g. Priya" autoFocus value={memberName}
              onChange={(e) => setMemberName(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter') addMember(); }}
            />
          </div>
          <button type="button" className="btn-primary" onClick={addMember}>Add roommate</button>
          <button type="button" className="btn-ghost" style={{ marginTop: 8 }} onClick={() => setMemberModal(false)}>Cancel</button>
        </Modal>
      )}

      {billModal && (
        <Modal onClose={() => setBillModal(null)}>
          <div className="d-handle" />
          <div className="modal-ttl">Add bill</div>
          <div className="f-group">
            <div className="f-label">Bill name</div>
            <input
              className="f-input" placeholder="e.g. Rent, Electricity, WiFi" autoFocus value={billModal.title}
              onChange={(e) => setBillModal((b) => ({ ...b, title: e.target.value }))}
            />
          </div>
          <div className="f-group">
            <div className="f-label">Amount (₹)</div>
            <input
              className="f-input" type="number" inputMode="decimal" placeholder="e.g. 12000" value={billModal.amount}
              onChange={(e) => setBillModal((b) => ({ ...b, amount: e.target.value }))}
            />
          </div>
          <div className="f-group">
            <div className="f-label">Paid by</div>
            <select className="f-input" value={billModal.paidBy} onChange={(e) => setBillModal((b) => ({ ...b, paidBy: +e.target.value }))}>
              {members.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
            </select>
          </div>
          <div className="f-group">
            <div className="f-label">Split among</div>
            <div className="chip-grp">
              {members.map((m) => {
                const on = billModal.splitAmong.includes(m.id);
                return (
                  <div
                    key={m.id} className={'chip-opt' + (on ? ' active' : '')}
                    onClick={() => setBillModal((b) => ({ ...b, splitAmong: on ? b.splitAmong.filter((x) => x !== m.id) : [...b.splitAmong, m.id] }))}
                  >{m.name}</div>
                );
              })}
            </div>
          </div>
          {billErr ? <div className="f-err-msg show">{billErr}</div> : null}
          <button type="button" className="btn-primary" style={{ marginTop: 12 }} onClick={addBill}>Add bill</button>
          <button type="button" className="btn-ghost" style={{ marginTop: 8 }} onClick={() => setBillModal(null)}>Cancel</button>
        </Modal>
      )}
    </div>
  );
}
