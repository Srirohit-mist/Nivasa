import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Capacitor } from '@capacitor/core';
import { useApp } from '../state/AppContext.jsx';
import { api, apij } from '../lib/api.js';
import {
  inr, SP_COLORS, SP_ICONS, monthKey, monthName, monthShort, shiftMonth, isMonthKey, timeAgo,
} from '../lib/format.js';
import { Modal } from '../components/ui.jsx';

const GROUP_KEY = 'niv_split_group';
const SHARE_BASE = Capacitor.isNativePlatform() ? 'https://nivasa-tau.vercel.app' : (typeof window !== 'undefined' ? window.location.origin : '');
const joinUrl = (token) => `${SHARE_BASE}/split/join/${token}`;
const readGroupKey = () => { try { return localStorage.getItem(GROUP_KEY) || ''; } catch { return ''; } };
const saveGroupKey = (id) => { try { if (id) localStorage.setItem(GROUP_KEY, id); else localStorage.removeItem(GROUP_KEY); } catch { /* ignore */ } };

/* All money math for one month. Bills and payments of other months never mix. */
function computeMonth(data, month) {
  const members = data.members || [];
  const byId = new Map(members.map((m) => [m.id, m]));
  const bills = (data.bills || []).filter((b) => b.month === month);
  const settled = (data.settled || []).filter((s) => s.month === month);
  const owes = {};
  const paid = {};
  members.forEach((m) => { owes[m.id] = 0; paid[m.id] = 0; });
  bills.forEach((b) => {
    const ids = (b.splitAmong && b.splitAmong.length ? b.splitAmong : members.map((m) => m.id)).filter((id) => byId.has(id));
    const valid = ids.length ? ids : members.map((m) => m.id);
    const n = valid.length || 1;
    valid.forEach((mid) => { owes[mid] = (owes[mid] || 0) + (+b.amount || 0) / n; });
    if (b.paidBy && paid[b.paidBy] != null) paid[b.paidBy] += +b.amount || 0;
  });
  const net = {};
  members.forEach((m) => { net[m.id] = (paid[m.id] || 0) - (owes[m.id] || 0); });
  settled.forEach((s) => {
    const amt = +s.amount || 0;
    if (net[s.fromId] != null) net[s.fromId] += amt;
    if (net[s.toId] != null) net[s.toId] -= amt;
  });
  const dAmt = members.filter((m) => net[m.id] < -1).map((m) => ({ ...m, left: -net[m.id] })).sort((a, b) => b.left - a.left);
  const cAmt = members.filter((m) => net[m.id] > 1).map((m) => ({ ...m, left: net[m.id] })).sort((a, b) => b.left - a.left);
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
  const total = bills.reduce((s, b) => s + (+b.amount || 0), 0);
  const settledTotal = settled.reduce((s, x) => s + (+x.amount || 0), 0);
  const pending = settles.reduce((s, x) => s + x.amount, 0);
  return { bills, settled, owes, paid, net, settles, total, settledTotal, pending };
}

function billCategory(title) {
  const t = String(title || '').toLowerCase();
  return Object.keys(SP_ICONS).find((k) => t.includes(k.toLowerCase())) || 'Other';
}

const newerGroup = (local, incoming) => {
  if (!local) return incoming;
  const a = String(local.updatedAt || '');
  const b = String(incoming.updatedAt || '');
  return b >= a ? incoming : local;
};

const copyText = async (text) => {
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch { /* fall through */ }
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(ta);
    return ok;
  } catch { return false; }
};

export default function Split() {
  const { user, token, lastEvent, showToast } = useApp();
  const [ov, setOv] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadErr, setLoadErr] = useState('');
  const [groupId, setGroupId] = useState(readGroupKey);
  const [month, setMonth] = useState(() => monthKey());
  const [memberModal, setMemberModal] = useState(false);
  const [memberName, setMemberName] = useState('');
  const [billModal, setBillModal] = useState(null);
  const [billErr, setBillErr] = useState('');
  const [inviteOpen, setInviteOpen] = useState(false);
  const [inviteTarget, setInviteTarget] = useState('');
  const [inviteName, setInviteName] = useState('');
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteErr, setInviteErr] = useState('');
  const [inviteBusy, setInviteBusy] = useState(false);
  const [inviteCreated, setInviteCreated] = useState(null);
  const [groupModal, setGroupModal] = useState(null);
  const [groupErr, setGroupErr] = useState('');
  const [inviteBusyToken, setInviteBusyToken] = useState('');

  const seqRef = useRef(0);
  const incomingSigRef = useRef(null);
  const groupsRef = useRef([]);
  const ovRef = useRef(null);
  ovRef.current = ov;
  groupsRef.current = ov?.groups || [];

  const groups = useMemo(() => ov?.groups || [], [ov]);
  const group = useMemo(() => groups.find((g) => g.id === groupId) || groups[0] || null, [groups, groupId]);
  const currentMonth = monthKey();

  useEffect(() => {
    window.scrollTo(0, 0);
  }, []);

  useEffect(() => {
    if (group && group.id !== groupId) {
      setGroupId(group.id);
      saveGroupKey(group.id);
    }
  }, [group, groupId]);

  const applyGroup = useCallback((serverGroup) => {
    if (!serverGroup?.id) return;
    setOv((prev) => {
      if (!prev) return prev;
      const exists = prev.groups.some((g) => g.id === serverGroup.id);
      return {
        ...prev,
        groups: exists
          ? prev.groups.map((g) => (g.id === serverGroup.id ? newerGroup(g, serverGroup) : g))
          : [...prev.groups, serverGroup],
      };
    });
  }, []);

  const fetchOverview = useCallback(async (silent = true) => {
    if (!token) return;
    const my = ++seqRef.current;
    try {
      const data = await api('/api/split/overview');
      if (my !== seqRef.current) return;
      setOv((prev) => {
        if (!prev) return data;
        const merged = (data.groups || []).map((g) => {
          const local = prev.groups.find((x) => x.id === g.id);
          return newerGroup(local, g);
        });
        return { ...data, groups: merged };
      });
      const sig = (data.incoming || []).map((i) => i.token).join('|');
      if (incomingSigRef.current == null) incomingSigRef.current = sig;
      else if (sig !== incomingSigRef.current) {
        incomingSigRef.current = sig;
        if ((data.incoming || []).length) showToast('📩 New request to join a rent split');
      }
      setLoadErr('');
    } catch (e) {
      if (!silent) setLoadErr(e.message);
      if (silent) incomingSigRef.current = incomingSigRef.current ?? null;
    } finally {
      setLoading(false);
    }
  }, [token, showToast]);

  useEffect(() => {
    if (!token) { setLoading(false); return undefined; }
    fetchOverview(false);
    const wake = () => { if (document.visibilityState !== 'hidden') fetchOverview(); };
    const poll = setInterval(wake, 20000);
    document.addEventListener('visibilitychange', wake);
    window.addEventListener('focus', wake);
    window.addEventListener('online', wake);
    return () => {
      clearInterval(poll);
      document.removeEventListener('visibilitychange', wake);
      window.removeEventListener('focus', wake);
      window.removeEventListener('online', wake);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  /* Live sync: any member adds a bill, marks a payment or joins → refetch. */
  useEffect(() => {
    if (!lastEvent || lastEvent.kind !== 'split' || !token) return;
    const mine = groupsRef.current.some((g) => g.id === lastEvent.groupId);
    if (lastEvent.actorId && lastEvent.actorId !== user?.id && mine) {
      if (lastEvent.action === 'joined') showToast(`👋 ${lastEvent.summary || 'Someone joined your split group'}`);
      else if (lastEvent.summary) showToast(`💸 ${lastEvent.summary}`);
      else showToast('💸 Rent split updated');
    }
    fetchOverview();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lastEvent]);

  /* ── Live data mutations (shared group document on the server) ── */
  const saveData = useCallback(async (nextData, okMsg) => {
    const g = ovRef.current?.groups.find((x) => x.id === group?.id) || group;
    if (!g) return null;
    try {
      const r = await api(`/api/split/groups/${g.id}`, {
        method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ data: nextData }),
      });
      if (r?.group) applyGroup(r.group);
      if (okMsg) showToast(okMsg);
      return r?.group || null;
    } catch (e) {
      showToast('Could not save: ' + e.message);
      fetchOverview();
      return null;
    }
  }, [applyGroup, fetchOverview, group, showToast]);

  const addMember = async () => {
    const name = memberName.trim();
    if (!name) return;
    if (!group) return;
    const data = group.data;
    const id = 'm' + Date.now().toString(36) + Math.floor(Math.random() * 1e4);
    const ok = await saveData({ ...data, members: [...data.members, { id, name }] }, `${name} added`);
    if (ok) {
      setMemberName('');
      setMemberModal(false);
    }
  };

  const removeMember = async (id) => {
    if (!group) return;
    const data = group.data;
    await saveData({
      members: data.members.filter((m) => m.id !== id),
      bills: data.bills.map((b) => ({ ...b, splitAmong: (b.splitAmong || []).filter((x) => x !== id) })),
      settled: data.settled.filter((s) => s.fromId !== id && s.toId !== id),
    }, 'Member removed');
  };

  const openBillModal = () => {
    const members = group?.data.members || [];
    if (!members.length) { showToast('Add roommates first'); return; }
    setBillErr('');
    setBillModal({ title: '', amount: '', paidBy: members[0].id, splitAmong: members.map((m) => m.id), month });
  };

  const addBill = async () => {
    if (!billModal || !group) return;
    const title = billModal.title.trim();
    const amount = parseFloat(billModal.amount);
    if (!title) { setBillErr('Enter a bill name.'); return; }
    if (!amount || amount <= 0) { setBillErr('Enter a valid amount.'); return; }
    const data = group.data;
    const splitAmong = billModal.splitAmong.length ? billModal.splitAmong : data.members.map((m) => m.id);
    const billMonth = isMonthKey(billModal.month) ? billModal.month : month;
    const bill = {
      id: 'b' + Date.now().toString(36) + Math.floor(Math.random() * 1e4),
      title, amount, paidBy: billModal.paidBy, splitAmong, month: billMonth,
      createdAt: new Date().toISOString(),
    };
    const ok = await saveData({ ...data, bills: [...data.bills, bill] }, `${title} added for ${monthShort(billMonth)}`);
    if (ok) {
      setBillModal(null);
      setMonth(billMonth);
    }
  };

  const removeBill = async (id) => {
    if (!group) return;
    const data = group.data;
    await saveData({ ...data, bills: data.bills.filter((b) => b.id !== id) }, 'Bill removed');
  };

  const markSettled = async (s) => {
    if (!group) return;
    const data = group.data;
    const amount = Math.round((+s.amount || 0) * 100) / 100;
    const settled = {
      id: 's' + Date.now().toString(36) + Math.floor(Math.random() * 1e4),
      fromId: s.fromId, toId: s.toId, amount, month,
      at: new Date().toISOString(), by: ov?.me?.id || '',
    };
    await saveData({ ...data, settled: [...data.settled, settled] }, `${inr(amount)} marked as paid`);
  };

  const removeSettled = async (id) => {
    if (!group) return;
    const data = group.data;
    await saveData({ ...data, settled: data.settled.filter((s) => s.id !== id) }, 'Payment reopened');
  };

  /* ── Groups ── */
  const createGroup = async () => {
    const name = (groupModal?.name || '').trim();
    if (!name) { setGroupErr('Enter a group name.'); return; }
    try {
      const r = await apij('/api/split/groups', { name });
      if (r?.group) {
        setOv((prev) => (prev ? { ...prev, groups: [...prev.groups, r.group] } : prev));
        setGroupId(r.group.id);
        saveGroupKey(r.group.id);
        setMonth(currentMonth);
        showToast(`Group “${name}” created`);
        setGroupModal(null);
      }
    } catch (e) { setGroupErr(e.message); }
  };

  const renameGroup = async () => {
    if (!group) return;
    const name = (groupModal?.name || '').trim();
    if (!name) { setGroupErr('Enter a group name.'); return; }
    try {
      const r = await api(`/api/split/groups/${group.id}`, {
        method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name }),
      });
      if (r?.group) applyGroup(r.group);
      showToast('Group renamed');
      setGroupModal(null);
    } catch (e) { setGroupErr(e.message); }
  };

  const deleteGroup = async () => {
    if (!group) return;
    const msg = group.role === 'owner'
      ? `Delete “${group.name}” for everyone? Members will lose access to this group.`
      : `Leave “${group.name}”?`;
    if (!window.confirm(msg)) return;
    try {
      await api(`/api/split/groups/${group.id}`, { method: 'DELETE' });
      setOv((prev) => (prev ? { ...prev, groups: prev.groups.filter((g) => g.id !== group.id) } : prev));
      saveGroupKey('');
      setGroupId('');
      showToast(group.role === 'owner' ? 'Group deleted' : 'Left the group');
    } catch (e) { showToast(e.message); }
  };

  /* ── Invites / join requests ── */
  const openInvite = (member) => {
    if (!group) return;
    if (!group.data.members.length) { showToast('Add roommates first'); return; }
    setInviteTarget(member?.id ? String(member.id) : '');
    setInviteName(member?.name || '');
    setInviteEmail('');
    setInviteErr('');
    setInviteCreated(null);
    setInviteBusy(false);
    setInviteOpen(true);
  };

  const createInvite = async () => {
    if (!group) return;
    const targetMember = inviteTarget ? group.data.members.find((m) => String(m.id) === inviteTarget) : null;
    const name = targetMember ? targetMember.name : inviteName.trim();
    if (!targetMember && !name) { setInviteErr('Choose a person or enter their name.'); return; }
    setInviteBusy(true);
    setInviteErr('');
    try {
      const r = await apij(`/api/split/groups/${group.id}/invites`, {
        memberId: targetMember ? targetMember.id : undefined,
        name: targetMember ? undefined : name,
        email: inviteEmail.trim(),
      });
      if (r?.group) applyGroup(r.group);
      setInviteCreated(r?.invite || null);
      if (r?.invite?.email) showToast('Request sent');
    } catch (e) {
      setInviteErr(e.message);
    } finally {
      setInviteBusy(false);
    }
  };

  const revokeInvite = async (token) => {
    if (!group) return;
    setInviteBusyToken(token);
    try {
      const r = await api(`/api/split/groups/${group.id}/invites/${token}`, { method: 'DELETE' });
      if (r?.group) applyGroup(r.group);
      if (inviteCreated?.token === token) setInviteCreated(null);
      showToast('Invite cancelled');
    } catch (e) { showToast(e.message); }
    finally { setInviteBusyToken(''); }
  };

  const shareLink = async (invite) => {
    const url = joinUrl(invite.token);
    if (navigator.share) {
      try {
        await navigator.share({
          title: `Join ${group?.name || 'rent split'} on Nivasa`,
          text: `Join “${group?.name || 'rent split'}” on Nivasa to split rent and bills.`,
          url,
        });
        return;
      } catch { /* user cancelled → fall back to copy */ }
    }
    const ok = await copyText(url);
    showToast(ok ? 'Link copied' : 'Could not copy. Long-press the link to copy.');
  };

  const copyLink = async (invite) => {
    const ok = await copyText(joinUrl(invite.token));
    showToast(ok ? 'Link copied' : 'Could not copy. Long-press the link to copy.');
  };

  const acceptIncoming = async (inv) => {
    setInviteBusyToken(inv.token);
    try {
      const r = await apij(`/api/split/invite/${encodeURIComponent(inv.token)}/accept`, {});
      if (r?.group) {
        saveGroupKey(r.group.id);
        setGroupId(r.group.id);
        applyGroup(r.group);
      }
      setOv((prev) => (prev ? { ...prev, incoming: prev.incoming.filter((i) => i.token !== inv.token) } : prev));
      showToast(`Joined “${inv.groupName}”`);
      fetchOverview();
    } catch (e) { showToast(e.message); }
    finally { setInviteBusyToken(''); }
  };

  const declineIncoming = async (inv) => {
    setInviteBusyToken(inv.token);
    try {
      await apij(`/api/split/invite/${encodeURIComponent(inv.token)}/decline`, {});
      setOv((prev) => (prev ? { ...prev, incoming: prev.incoming.filter((i) => i.token !== inv.token) } : prev));
      showToast('Request declined');
    } catch (e) { showToast(e.message); }
    finally { setInviteBusyToken(''); }
  };

  /* ── Derived data for the selected group + month ── */
  const meId = ov?.me?.id || user?.id || '';
  const data = group?.data || { members: [], bills: [], settled: [] };
  const monthCalc = useMemo(() => computeMonth(data, month), [data, month]);
  const allMonths = useMemo(() => {
    const set = new Set([currentMonth, month]);
    data.bills.forEach((b) => { if (isMonthKey(b.month)) set.add(b.month); });
    data.settled.forEach((s) => { if (isMonthKey(s.month)) set.add(s.month); });
    return [...set].sort().reverse();
  }, [data, month, currentMonth]);

  const { members, bills } = { members: data.members, bills: monthCalc.bills };
  const settled = monthCalc.settled;
  const { net, settles, owes, total } = monthCalc;
  const pendingInvites = (group?.invites || []).filter((i) => i.status === 'pending');
  const nameOf = (id) => members.find((m) => m.id === id)?.name || 'Unknown';
  const pendingFor = (memberId) => pendingInvites.find((i) => String(i.memberId) === String(memberId));

  if (!token) {
    return (
      <div id="view-split" className="view active">
        <div className="split-hdr">
          <div className="hdr-inner">
            <div className="split-title">💸 Rent Splitter</div>
            <div className="split-sub">Split rent and bills month by month with roommates</div>
          </div>
        </div>
        <div style={{ textAlign: 'center', padding: '40px 20px', color: 'var(--muted)', fontSize: 13 }}>
          Log in to open your rent splits.
        </div>
      </div>
    );
  }

  return (
    <div id="view-split" className="view active">
      <div className="split-hdr">
        <div className="hdr-inner">
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, marginBottom: 14 }}>
            <div style={{ minWidth: 0 }}>
              <div className="split-title">💸 Rent Splitter</div>
              <div className="split-sub" style={{ marginBottom: 0 }}>Month-wise rent & bill split · live shared</div>
            </div>
            <button type="button" className="hdr-capsule" onClick={() => { setGroupErr(''); setGroupModal({ mode: 'new', name: '' }); }}>＋ New group</button>
          </div>

          {group && (
            <div className="sp-group-row">
              <select
                className="sp-group-select"
                value={group.id}
                onChange={(e) => { setGroupId(e.target.value); saveGroupKey(e.target.value); }}
                aria-label="Choose split group"
              >
                {groups.map((g) => <option key={g.id} value={g.id}>{g.name}{g.role === 'member' ? ' (shared)' : ''}</option>)}
              </select>
              {group.role === 'owner' && (
                <button type="button" className="sp-icon-btn" title="Rename group" onClick={() => { setGroupErr(''); setGroupModal({ mode: 'rename', name: group.name }); }}>✎</button>
              )}
              <button type="button" className="sp-icon-btn" title={group.role === 'owner' ? 'Delete group' : 'Leave group'} onClick={deleteGroup}>🗑</button>
            </div>
          )}

          <div className="sp-month-nav">
            <button type="button" className="sp-month-btn" onClick={() => setMonth(shiftMonth(month, -1))} aria-label="Previous month">‹</button>
            <div className="sp-month-lbl">
              {monthName(month)}
              {month !== currentMonth && (
                <button type="button" className="sp-month-today" onClick={() => setMonth(currentMonth)}>This month</button>
              )}
            </div>
            <button type="button" className="sp-month-btn" onClick={() => setMonth(shiftMonth(month, 1))} aria-label="Next month">›</button>
          </div>

          <div className="sp-total-box">
            <div className="sp-total-amt" id="sp-grand-total">{inr(total)}</div>
            <div className="sp-total-lbl">
              Total bills · {monthShort(month)} · <span>{members.length}</span> member{members.length === 1 ? '' : 's'}
            </div>
            {total > 0 && (
              <div className="sp-total-status">
                {settles.length === 0
                  ? `✓ All settled · ${inr(monthCalc.settledTotal)} marked paid`
                  : `${inr(monthCalc.pending)} still to pay · ${inr(monthCalc.settledTotal)} marked paid`}
              </div>
            )}
          </div>

          {group && (
            <button type="button" className="sp-share-btn" onClick={() => openInvite(null)}>
              🔗 Invite / share group{typeof group.users?.length === 'number' ? ` · ${group.users.length} on Nivasa` : ''}
            </button>
          )}
        </div>
      </div>

      {loading && !ov ? (
        <div style={{ textAlign: 'center', padding: '40px 20px', color: 'var(--muted)', fontSize: 13 }}>Loading your rent splits…</div>
      ) : loadErr && !ov ? (
        <div style={{ textAlign: 'center', padding: '40px 20px' }}>
          <div style={{ color: 'var(--err)', fontSize: 13, marginBottom: 10 }}>{loadErr}</div>
          <button type="button" className="btn-primary" style={{ maxWidth: 220, margin: '0 auto' }} onClick={() => fetchOverview(false)}>Try again</button>
        </div>
      ) : !group ? (
        <div style={{ textAlign: 'center', padding: '40px 20px', color: 'var(--muted)', fontSize: 13 }}>No split group yet.</div>
      ) : (
        <>
          {(ov?.incoming || []).length > 0 && (
            <div style={{ padding: '14px 16px 0' }}>
              <div className="sp-section-hdr" style={{ padding: '4px 2px 6px' }}>Requests to join</div>
              {ov.incoming.map((inv) => (
                <div className="sp-incoming-card" key={inv.token}>
                  <div className="sp-dot" style={{ background: 'var(--forest)' }}>{(inv.fromName || '?').charAt(0).toUpperCase()}</div>
                  <div className="sp-incoming-info">
                    <div className="sp-incoming-ttl">{inv.fromName} invited you</div>
                    <div className="sp-incoming-sub">Join “{inv.groupName}” as {inv.asName} · {inv.memberCount} member{inv.memberCount === 1 ? '' : 's'}</div>
                  </div>
                  <div className="sp-incoming-btns">
                    <button type="button" className="settle-done-btn" disabled={inviteBusyToken === inv.token} onClick={() => acceptIncoming(inv)}>Join</button>
                    <button type="button" className="sp-decline-btn" disabled={inviteBusyToken === inv.token} onClick={() => declineIncoming(inv)}>Decline</button>
                  </div>
                </div>
              ))}
            </div>
          )}

          <div className="sp-grid">
            <div>
              <div className="sp-section-hdr">Roommates</div>
              <div className="sp-card">
                <div className="sp-card-hdr">
                  <div className="sp-card-ttl">{members.length} people · same data for everyone</div>
                  <button type="button" className="sp-card-add" onClick={() => setMemberModal(true)}>+ Add</button>
                </div>
                {!members.length ? <div className="sp-empty">No roommates yet. Add people to start splitting.</div> : members.map((m, i) => {
                  const isMe = m.userId && m.userId === meId;
                  const pInv = pendingFor(m.id);
                  return (
                    <div className="sp-member" key={m.id}>
                      <div className="sp-dot" style={{ background: SP_COLORS[i % SP_COLORS.length] }}>{m.name.charAt(0).toUpperCase()}</div>
                      <div className="sp-member-name">
                        {m.name}{isMe ? ' (you)' : ''}
                        {pInv && <span className="sp-pending-tag">{pInv.email ? 'Request sent' : 'Invite pending'}</span>}
                        {!m.userId && !pInv && <span className="sp-offline-tag">local only</span>}
                      </div>
                      <div className="sp-member-amt" style={{ color: (net[m.id] || 0) >= 0 ? 'var(--ok)' : 'var(--err)' }}>
                        {(net[m.id] || 0) >= 0 ? '+' : '-'}{inr(Math.abs(net[m.id] || 0))}
                      </div>
                      {!m.userId && (
                        <button type="button" className="sp-member-ic" title={`Invite ${m.name}`} onClick={() => openInvite(m)}>🔗</button>
                      )}
                      <button type="button" className="sp-member-del" onClick={() => removeMember(m.id)} aria-label={`Remove ${m.name}`}>✕</button>
                    </div>
                  );
                })}
              </div>

              <div className="sp-section-hdr">Bills · {monthShort(month)}</div>
              <div className="sp-card">
                <div className="sp-card-hdr">
                  <div className="sp-card-ttl">{bills.length} bill{bills.length === 1 ? '' : 's'} · {inr(total)}</div>
                  <button type="button" className="sp-card-add" onClick={openBillModal}>+ Add bill</button>
                </div>
                {!bills.length ? <div className="sp-empty">No bills for {monthName(month)}. Add rent, electricity, WiFi…</div> : bills.map((b) => {
                  const payer = members.find((m) => m.id === b.paidBy);
                  return (
                    <div className="sp-bill" key={b.id}>
                      <div className="sp-bill-ico">{SP_ICONS[billCategory(b.title)] || '📋'}</div>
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

              {settled.length > 0 && (
                <>
                  <div className="sp-section-hdr">Payments marked paid · {monthShort(month)}</div>
                  <div className="sp-card">
                    {settled.map((s) => (
                      <div className="sp-paid-row" key={s.id}>
                        <div className="sp-paid-ico">💸</div>
                        <div className="sp-paid-info">
                          <div className="sp-paid-ttl">{nameOf(s.fromId)} paid {nameOf(s.toId)}</div>
                          <div className="sp-paid-sub">{inr(s.amount)} · {s.at ? timeAgo(s.at) : monthName(s.month)}</div>
                        </div>
                        <button type="button" className="sp-bill-del" title="Undo payment" onClick={() => removeSettled(s.id)}>↺</button>
                      </div>
                    ))}
                  </div>
                </>
              )}
            </div>

            <div>
              <div className="sp-section-hdr">Who owes whom · {monthShort(month)}</div>
              {!bills.length || !members.length ? (
                <div className="sp-card" style={{ padding: '18px 16px', textAlign: 'center', fontSize: 13, color: 'var(--muted)' }}>
                  No bills for {monthName(month)} yet.
                </div>
              ) : settles.length === 0 ? (
                <div className="sp-card" style={{ padding: '18px 16px', textAlign: 'center', fontSize: 13, color: 'var(--ok)', fontWeight: 600 }}>
                  ✓ All settled — no one owes anything.
                </div>
              ) : (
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
              )}

              {bills.length > 0 && members.length > 0 && (
                <>
                  <div className="sp-section-hdr">Per-person share · {monthShort(month)}</div>
                  <div className="sp-card">
                    {members.map((m, i) => (
                      <div className="sp-member" key={m.id}>
                        <div className="sp-dot" style={{ background: SP_COLORS[i % SP_COLORS.length] }}>{m.name.charAt(0).toUpperCase()}</div>
                        <div className="sp-member-name">{m.name}{m.userId === meId ? ' (you)' : ''}</div>
                        <div className="sp-member-amt">{inr(owes[m.id] || 0)} share</div>
                      </div>
                    ))}
                  </div>
                </>
              )}

              <div className="sp-section-hdr">Month history</div>
              <div className="sp-card">
                {allMonths.map((mk) => {
                  const h = computeMonth(data, mk);
                  const active = mk === month;
                  return (
                    <button type="button" className={'sp-hist-row' + (active ? ' active' : '')} key={mk} onClick={() => setMonth(mk)}>
                      <div style={{ minWidth: 0, textAlign: 'left' }}>
                        <div className="sp-hist-m">{monthName(mk)}{mk === currentMonth ? ' · Now' : ''}</div>
                        <div className="sp-hist-sub">
                          {h.bills.length} bill{h.bills.length === 1 ? '' : 's'} · {inr(h.total)} · {inr(h.settledTotal)} paid
                        </div>
                      </div>
                      <span className={'sp-hist-badge' + (h.settles.length ? ' due' : ' ok')}>
                        {h.settles.length ? `${inr(h.pending)} pending` : (h.bills.length ? '✓ Settled' : 'No bills')}
                      </span>
                    </button>
                  );
                })}
              </div>

              <div className="sp-section-hdr">Activity</div>
              <div className="sp-card">
                {!(group.activity || []).length ? (
                  <div className="sp-empty">No activity yet. New bills and payments show here for everyone.</div>
                ) : (group.activity || []).slice(0, 12).map((a) => (
                  <div className="sp-act-row" key={a.id}>
                    <div className="sp-act-ico">{a.kind === 'paid' ? '💸' : a.kind === 'bill' ? '🧾' : a.kind === 'join' ? '👋' : a.kind === 'invite' ? '✉️' : a.kind === 'member' ? '👤' : '📁'}</div>
                    <div className="sp-act-info">
                      <div className="sp-act-text">{a.text}</div>
                      <div className="sp-act-sub">{a.at ? timeAgo(a.at) : ''}</div>
                    </div>
                  </div>
                ))}
              </div>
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
                <div className="sp-hint">They are added to the shared group right away. Use 🔗 on their row to invite them to a Nivasa account so they can see and edit the same data.</div>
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
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                <div className="f-group">
                  <div className="f-label">Amount (₹)</div>
                  <input
                    className="f-input" type="number" inputMode="decimal" placeholder="e.g. 12000" value={billModal.amount}
                    onChange={(e) => setBillModal((b) => ({ ...b, amount: e.target.value }))}
                  />
                </div>
                <div className="f-group">
                  <div className="f-label">Month</div>
                  <input
                    className="f-input" type="month" value={billModal.month}
                    onChange={(e) => setBillModal((b) => ({ ...b, month: e.target.value || month }))}
                  />
                </div>
              </div>
              <div className="f-group">
                <div className="f-label">Paid by</div>
                <select className="f-input" value={billModal.paidBy} onChange={(e) => setBillModal((b) => ({ ...b, paidBy: e.target.value }))}>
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

          {groupModal && (
            <Modal onClose={() => setGroupModal(null)}>
              <div className="d-handle" />
              <div className="modal-ttl">{groupModal.mode === 'rename' ? 'Rename group' : 'New split group'}</div>
              <div className="f-group">
                <div className="f-label">Group name</div>
                <input
                  className="f-input" placeholder="e.g. Flat 302 rent split" autoFocus maxLength={50} value={groupModal.name}
                  onChange={(e) => setGroupModal((g) => ({ ...g, name: e.target.value }))}
                  onKeyDown={(e) => { if (e.key === 'Enter') (groupModal.mode === 'rename' ? renameGroup() : createGroup()); }}
                />
                {groupModal.mode === 'new' && <div className="sp-hint">Create separate groups for different flats or trips. Each group has its own members, month history and invites.</div>}
              </div>
              {groupErr ? <div className="f-err-msg show">{groupErr}</div> : null}
              <button type="button" className="btn-primary" style={{ marginTop: 8 }} onClick={groupModal.mode === 'rename' ? renameGroup : createGroup}>
                {groupModal.mode === 'rename' ? 'Save name' : 'Create group'}
              </button>
              <button type="button" className="btn-ghost" style={{ marginTop: 8 }} onClick={() => setGroupModal(null)}>Cancel</button>
            </Modal>
          )}

          {inviteOpen && group && (
            <Modal onClose={() => setInviteOpen(false)}>
              <div className="d-handle" />
              <div className="modal-ttl">Invite to “{group.name}”</div>

              {inviteCreated ? (
                <>
                  <div className="sp-invite-ok">
                    {inviteCreated.email
                      ? <>Request sent to <strong>{inviteCreated.email}</strong>. They will see it on their Rent Splitter page. You can also share this link:</>
                      : <>Send this link to <strong>{inviteCreated.memberName}</strong>. They must log in or create a free Nivasa account to join.</>}
                  </div>
                  <div className="sp-link-box">{joinUrl(inviteCreated.token)}</div>
                  <div style={{ display: 'flex', gap: 8, marginTop: 10 }}>
                    <button type="button" className="btn-primary" style={{ flex: 1, padding: '11px 10px' }} onClick={() => shareLink(inviteCreated)}>Share link</button>
                    <button type="button" className="btn-ghost" style={{ flex: 1, padding: '11px 10px' }} onClick={() => copyLink(inviteCreated)}>Copy link</button>
                  </div>
                  <div className="sp-hint" style={{ marginTop: 10 }}>
                    When they join, both accounts see the same bills, payments and history. Any change by one person appears for everyone.
                  </div>
                  <button type="button" className="btn-ghost" style={{ marginTop: 12 }} onClick={() => { setInviteCreated(null); setInviteEmail(''); setInviteName(''); setInviteTarget(''); }}>Invite someone else</button>
                  <button type="button" className="sp-text-btn" onClick={() => setInviteOpen(false)}>Done</button>
                </>
              ) : (
                <>
                  <div className="f-group">
                    <div className="f-label">Who do you want to add?</div>
                    <select className="f-input" value={inviteTarget} onChange={(e) => { setInviteTarget(e.target.value); setInviteErr(''); }}>
                      <option value="">New person…</option>
                      {members.filter((m) => !m.userId).map((m) => (
                        <option key={m.id} value={m.id}>{m.name}</option>
                      ))}
                    </select>
                  </div>
                  {!inviteTarget && (
                    <div className="f-group">
                      <div className="f-label">Their name</div>
                      <input
                        className="f-input" placeholder="e.g. Priya" value={inviteName}
                        onChange={(e) => { setInviteName(e.target.value); setInviteErr(''); }}
                      />
                    </div>
                  )}
                  <div className="f-group">
                    <div className="f-label">Nivasa account email (optional)</div>
                    <input
                      className="f-input" type="email" inputMode="email" placeholder="priya@example.com" value={inviteEmail}
                      onChange={(e) => { setInviteEmail(e.target.value); setInviteErr(''); }}
                    />
                    <div className="sp-hint">With an email, we send a join request to their account. Leave it empty to only create a link you can share anywhere.</div>
                  </div>
                  {inviteErr ? <div className="f-err-msg show">{inviteErr}</div> : null}
                  <button type="button" className="btn-primary" style={{ marginTop: 12 }} disabled={inviteBusy} onClick={createInvite}>
                    {inviteBusy ? 'Preparing…' : inviteEmail.trim() ? 'Send request' : 'Create join link'}
                  </button>
                  <button type="button" className="btn-ghost" style={{ marginTop: 8 }} onClick={() => setInviteOpen(false)}>Cancel</button>
                </>
              )}

              {!inviteCreated && pendingInvites.length > 0 && (
                <div style={{ marginTop: 18 }}>
                  <div className="f-label">Pending invites</div>
                  {pendingInvites.map((inv) => (
                    <div className="sp-invite-row" key={inv.token}>
                      <div style={{ minWidth: 0 }}>
                        <div className="sp-invite-name">{inv.memberName}</div>
                        <div className="sp-invite-sub">{inv.email ? `Request → ${inv.email}` : 'Join link'} · {inv.createdAt ? timeAgo(inv.createdAt) : ''}</div>
                      </div>
                      <button type="button" className="sp-invite-act" onClick={() => copyLink(inv)}>Copy link</button>
                      <button type="button" className="sp-invite-x" disabled={inviteBusyToken === inv.token} onClick={() => revokeInvite(inv.token)} aria-label="Cancel invite">✕</button>
                    </div>
                  ))}
                </div>
              )}

              {(group.invites || []).some((i) => i.status !== 'pending') && (
                <div style={{ marginTop: 14 }}>
                  <div className="f-label">Past invites</div>
                  {(group.invites || []).filter((i) => i.status !== 'pending').slice(-6).reverse().map((inv) => (
                    <div className="sp-invite-row" key={inv.token}>
                      <div style={{ minWidth: 0 }}>
                        <div className="sp-invite-name">{inv.memberName}</div>
                        <div className="sp-invite-sub">{inv.email || 'Join link'} · {inv.acceptedAt ? timeAgo(inv.acceptedAt) : inv.createdAt ? timeAgo(inv.createdAt) : ''}</div>
                      </div>
                      <span className={'sp-hist-badge ' + (inv.status === 'accepted' ? 'ok' : 'due')}>{inv.status === 'accepted' ? 'Joined ✓' : 'Declined'}</span>
                    </div>
                  ))}
                </div>
              )}
            </Modal>
          )}
        </>
      )}
    </div>
  );
}

/* ── /split/join/:token — invite link landing page ── */
export function SplitJoin() {
  const { token: inviteToken } = useParams();
  const navigate = useNavigate();
  const { user, token, authLoading, openAuth, showToast } = useApp();
  const [info, setInfo] = useState(null);
  const [err, setErr] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState('');

  useEffect(() => {
    window.scrollTo(0, 0);
  }, []);

  useEffect(() => {
    if (!user || !token) return undefined;
    let active = true;
    setLoading(true);
    setErr('');
    api(`/api/split/invite/${encodeURIComponent(inviteToken || '')}`)
      .then((r) => { if (active) setInfo(r); })
      .catch((e) => { if (active) setErr(e.message); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [user, token, inviteToken]);

  if (authLoading) return null;

  if (!user) {
    return (
      <div className="gate-wrap">
        <div className="gate-card">
          <div style={{ fontSize: 42, marginBottom: 8 }}>🤝</div>
          <div className="gate-ttl">Join a rent split</div>
          <p className="gate-sub">Log in or create a free account to see this shared rent split. You will come back to this invite.</p>
          <button type="button" className="btn-primary" onClick={() => openAuth(`/split/join/${inviteToken}`)}>Log in or create account</button>
          <button type="button" className="btn-ghost" style={{ marginTop: 8 }} onClick={() => navigate('/discover')}>← Continue browsing</button>
        </div>
      </div>
    );
  }

  if (loading) {
    return <div style={{ textAlign: 'center', padding: '60px 20px', color: 'var(--muted)', fontSize: 13 }}>Checking your invite…</div>;
  }

  if (err) {
    return (
      <div className="gate-wrap">
        <div className="gate-card">
          <div style={{ fontSize: 42, marginBottom: 8 }}>🔗</div>
          <div className="gate-ttl">Invite not available</div>
          <p className="gate-sub">{err}</p>
          <button type="button" className="btn-primary" onClick={() => navigate('/split')}>Go to Rent Splitter</button>
        </div>
      </div>
    );
  }

  if (!info) return null;

  if (info.alreadyMember) {
    return (
      <div className="gate-wrap">
        <div className="gate-card">
          <div style={{ fontSize: 42, marginBottom: 8 }}>✓</div>
          <div className="gate-ttl">You are already in “{info.groupName}”</div>
          <p className="gate-sub">Open the group on your Rent Splitter to see the latest bills and payments.</p>
          <button type="button" className="btn-primary" onClick={() => navigate('/split')}>Open group</button>
        </div>
      </div>
    );
  }

  if (info.emailMismatch) {
    return (
      <div className="gate-wrap">
        <div className="gate-card">
          <div style={{ fontSize: 42, marginBottom: 8 }}>🔐</div>
          <div className="gate-ttl">This request is for another account</div>
          <p className="gate-sub">
            {info.fromName} sent this request to {info.invitedEmail}, but you are logged in as {user.email}. Log in with that account, or ask {info.fromName} for a new join link.
          </p>
          <button type="button" className="btn-primary" onClick={() => navigate('/split')}>Go to Rent Splitter</button>
        </div>
      </div>
    );
  }

  if (info.status !== 'pending') {
    return (
      <div className="gate-wrap">
        <div className="gate-card">
          <div style={{ fontSize: 42, marginBottom: 8 }}>⌛</div>
          <div className="gate-ttl">This invite is no longer active</div>
          <p className="gate-sub">Ask {info.fromName} to send a new request for “{info.groupName}”.</p>
          <button type="button" className="btn-primary" onClick={() => navigate('/split')}>Go to Rent Splitter</button>
        </div>
      </div>
    );
  }

  const accept = async () => {
    setBusy('accept');
    try {
      const r = await apij(`/api/split/invite/${encodeURIComponent(inviteToken)}/accept`, {});
      if (r?.group?.id) saveGroupKey(r.group.id);
      showToast(`Joined “${info.groupName}”`);
      navigate('/split', { replace: true });
    } catch (e) { setErr(e.message); }
    finally { setBusy(''); }
  };

  const decline = async () => {
    setBusy('decline');
    try {
      await apij(`/api/split/invite/${encodeURIComponent(inviteToken)}/decline`, {});
      showToast('Request declined');
      navigate('/split', { replace: true });
    } catch (e) { setErr(e.message); }
    finally { setBusy(''); }
  };

  return (
    <div className="gate-wrap">
      <div className="gate-card">
        <div style={{ fontSize: 42, marginBottom: 8 }}>🤝</div>
        <div className="gate-ttl">Join “{info.groupName}”</div>
        <p className="gate-sub">
          <strong>{info.fromName}</strong> invited you to join as <strong>{info.asName}</strong>. Everyone in the group shares the same data: when anyone adds a bill, marks rent paid or changes something, it updates for all members.
        </p>
        <div className="sp-join-facts">
          <span>👥 {info.memberCount} member{info.memberCount === 1 ? '' : 's'}</span>
          <span>📅 Month-wise history</span>
          <span>🔁 Live sync</span>
        </div>
        <button type="button" className="btn-primary" disabled={!!busy} onClick={accept}>{busy === 'accept' ? 'Joining…' : 'Join group'}</button>
        <button type="button" className="btn-ghost" style={{ marginTop: 8 }} disabled={!!busy} onClick={decline}>{busy === 'decline' ? 'Declining…' : 'Decline'}</button>
        <button type="button" className="sp-text-btn" onClick={() => navigate('/discover')}>Not now</button>
      </div>
    </div>
  );
}
