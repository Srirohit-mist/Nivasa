/* ═══════════════════════════════════════════════════════════════
   RENT SPLITTER — shared groups, invites, month history, activity
   and month-wise landlord rent marks.

   Storage: the existing public.tenant_private_data table (one row per
   user, split_data jsonb). A shared group lives only in its owner's row;
   members hold a pointer { groupId, ownerId } in their own row. The
   server checks membership before every read or write, so all members
   read and change the same document.
═══════════════════════════════════════════════════════════════ */
const crypto = require('crypto');

const MONTH_RE = /^\d{4}-(0[1-9]|1[0-2])$/;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MAX_GROUPS = 10;
const MAX_SHARED = 30;
const MAX_MEMBERS = 30;
const MAX_BILLS = 2000;
const MAX_SETTLED = 2000;
const MAX_ACTIVITY = 120;
const MAX_INVITES = 40;

const curMonth = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
};
const round2 = (n) => Math.round(n * 100) / 100;
const newId = (prefix) => `${prefix}${Date.now().toString(36)}${crypto.randomBytes(3).toString('hex')}`;
const inr = (n) => '₹' + Math.round(+n || 0).toLocaleString('en-IN');
const monthLabel = (key) => {
  if (!MONTH_RE.test(String(key || ''))) return 'this month';
  const d = new Date(`${key}-01T00:00:00Z`);
  return d.toLocaleString('en-IN', { month: 'short', year: 'numeric', timeZone: 'UTC' });
};
const nameFallback = (user) => String(user?.name || (user?.email || '').split('@')[0] || 'You').trim().slice(0, 40) || 'You';

function monthOf(value) {
  let d = null;
  if (typeof value === 'number' || /^\d{12,}$/.test(String(value || ''))) d = new Date(Number(value));
  else if (typeof value === 'string' && value) d = new Date(value);
  if (d && !Number.isNaN(d.getTime())) {
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
  }
  return curMonth();
}

/* ── Row helpers ─────────────────────────────────────────────── */

function normalizeSplitDoc(raw) {
  const r = raw && typeof raw === 'object' ? raw : {};
  return {
    members: Array.isArray(r.members) ? r.members : [],
    bills: Array.isArray(r.bills) ? r.bills : [],
    settled: Array.isArray(r.settled) ? r.settled : [],
    groups: Array.isArray(r.groups) ? r.groups.filter((g) => g && typeof g === 'object' && g.id && g.data && Array.isArray(g.data.members) && Array.isArray(g.data.bills)) : [],
    sharedWith: Array.isArray(r.sharedWith) ? r.sharedWith.filter((x) => x && x.groupId && x.ownerId) : [],
    rentMarks: r.rentMarks && typeof r.rentMarks === 'object' && !Array.isArray(r.rentMarks) ? r.rentMarks : {},
  };
}

function makeSupa(supa) {
  async function readRow(userId) {
    const { data, error } = await supa.from('tenant_private_data').select('split_data').eq('owner_id', userId).maybeSingle();
    if (error) throw error;
    return data ? data.split_data : null;
  }
  async function writeRow(userId, doc) {
    const first = doc.groups && doc.groups[0];
    if (first && first.data) {
      doc.members = first.data.members || [];
      doc.bills = first.data.bills || [];
      doc.settled = first.data.settled || [];
    }
    const { error } = await supa.from('tenant_private_data').upsert({
      owner_id: userId, split_data: doc, updated_at: new Date().toISOString(),
    }, { onConflict: 'owner_id' });
    if (error) throw error;
  }
  return { readRow, writeRow };
}

/* ── Data cleaning ───────────────────────────────────────────── */

function sanitizeData(input, previous) {
  const src = input && typeof input === 'object' ? input : {};
  const members = [];
  const seenM = new Set();
  for (const m of Array.isArray(src.members) ? src.members.slice(0, MAX_MEMBERS * 2) : []) {
    if (!m || typeof m !== 'object') continue;
    const id = String(m.id ?? '').slice(0, 60);
    const name = String(m.name ?? '').trim().slice(0, 40);
    if (!id || !name || seenM.has(id)) continue;
    seenM.add(id);
    const out = { id, name };
    if (m.userId && typeof m.userId === 'string') out.userId = m.userId.slice(0, 60);
    members.push(out);
    if (members.length >= MAX_MEMBERS) break;
  }
  const memberIds = new Set(members.map((m) => m.id));

  const bills = [];
  const seenB = new Set();
  const prevBills = new Map(((previous?.bills) || []).map((b) => [String(b.id), b]));
  for (const b of Array.isArray(src.bills) ? src.bills.slice(0, MAX_BILLS * 2) : []) {
    if (!b || typeof b !== 'object') continue;
    const id = String(b.id ?? '').slice(0, 60);
    const title = String(b.title ?? '').trim().slice(0, 60);
    const amount = round2(Number(b.amount));
    if (!id || !title || !Number.isFinite(amount) || amount <= 0 || amount > 1e9 || seenB.has(id)) continue;
    seenB.add(id);
    const prev = prevBills.get(id);
    let month = String(b.month ?? '');
    if (!MONTH_RE.test(month)) month = prev && MONTH_RE.test(String(prev.month || '')) ? prev.month : monthOf(prev?.createdAt || b.createdAt || id);
    const paidBy = memberIds.has(String(b.paidBy)) ? String(b.paidBy) : (members[0]?.id || '');
    let splitAmong = (Array.isArray(b.splitAmong) ? b.splitAmong : members.map((m) => m.id)).map(String).filter((x) => memberIds.has(x));
    splitAmong = [...new Set(splitAmong)];
    if (!splitAmong.length) splitAmong = members.map((m) => m.id);
    bills.push({ id, title, amount, paidBy, splitAmong, month, createdAt: String(b.createdAt || prev?.createdAt || new Date().toISOString()).slice(0, 40) });
    if (bills.length >= MAX_BILLS) break;
  }

  const settled = [];
  const seenS = new Set();
  for (const s of Array.isArray(src.settled) ? src.settled.slice(0, MAX_SETTLED * 2) : []) {
    if (!s || typeof s !== 'object') continue;
    const id = String(s.id ?? '').slice(0, 60);
    const amount = round2(Number(s.amount));
    const fromId = String(s.fromId ?? '');
    const toId = String(s.toId ?? '');
    if (!id || !Number.isFinite(amount) || amount <= 0 || amount > 1e9 || seenS.has(id)) continue;
    if (!memberIds.has(fromId) || !memberIds.has(toId) || fromId === toId) continue;
    seenS.add(id);
    const month = MONTH_RE.test(String(s.month || '')) ? String(s.month) : monthOf(s.at || id);
    const out = { id, fromId, toId, amount, month, at: String(s.at || new Date().toISOString()).slice(0, 40) };
    if (s.by && typeof s.by === 'string') out.by = s.by.slice(0, 60);
    settled.push(out);
    if (settled.length >= MAX_SETTLED) break;
  }

  return { members, bills, settled };
}

/* ── Activity log (built from the difference between two versions) ── */

function buildActivity(oldData, newData, actor, actorId, actorMemberId) {
  const acts = [];
  const oldMembers = new Map(((oldData?.members) || []).map((m) => [String(m.id), m]));
  const newMembers = new Map(((newData?.members) || []).map((m) => [String(m.id), m]));
  const nameOf = (id) => (newMembers.get(String(id)) || oldMembers.get(String(id)) || {}).name || 'Someone';

  for (const [id, m] of newMembers) {
    if (!oldMembers.has(id)) acts.push({ kind: 'member', text: `${actor} added ${m.name} to the group`, month: curMonth() });
    else if (oldMembers.get(id).name !== m.name) acts.push({ kind: 'member', text: `${actor} renamed ${oldMembers.get(id).name} to ${m.name}`, month: curMonth() });
  }
  for (const [id, m] of oldMembers) {
    if (!newMembers.has(id)) acts.push({ kind: 'member', text: `${actor} removed ${m.name} from the group`, month: curMonth() });
  }

  const oldBills = new Map(((oldData?.bills) || []).map((b) => [String(b.id), b]));
  const newBills = new Map(((newData?.bills) || []).map((b) => [String(b.id), b]));
  for (const [id, b] of newBills) {
    if (!oldBills.has(id)) {
      acts.push({ kind: 'bill', text: `${actor} added ${b.title} · ${inr(b.amount)} for ${monthLabel(b.month)}`, month: b.month });
    } else {
      const o = oldBills.get(id);
      const changed = +o.amount !== +b.amount || o.title !== b.title || o.month !== b.month || o.paidBy !== b.paidBy
        || JSON.stringify(o.splitAmong) !== JSON.stringify(b.splitAmong);
      if (changed) acts.push({ kind: 'bill', text: `${actor} updated ${b.title} · ${inr(b.amount)} for ${monthLabel(b.month)}`, month: b.month });
    }
  }
  for (const [id, b] of oldBills) {
    if (!newBills.has(id)) acts.push({ kind: 'bill', text: `${actor} removed ${b.title} · ${inr(b.amount)} (${monthLabel(b.month)})`, month: b.month });
  }

  const oldSettled = new Map(((oldData?.settled) || []).map((s) => [String(s.id), s]));
  const newSettled = new Map(((newData?.settled) || []).map((s) => [String(s.id), s]));
  for (const [id, s] of newSettled) {
    if (!oldSettled.has(id)) {
      acts.push({ kind: 'paid', text: `${actor} marked ${nameOf(s.fromId)} → ${nameOf(s.toId)} ${inr(s.amount)} as paid for ${monthLabel(s.month)}`, month: s.month });
    }
  }
  for (const [id, s] of oldSettled) {
    if (!newSettled.has(id)) {
      acts.push({ kind: 'paid', text: `${actor} reopened ${nameOf(s.fromId)} → ${nameOf(s.toId)} ${inr(s.amount)} (${monthLabel(s.month)})`, month: s.month });
    }
  }

  const now = Date.now();
  return acts.map((a, i) => ({
    id: newId('a'), at: new Date(now + i).toISOString(), actorId, actorName: actor, actorMemberId: actorMemberId || null, ...a,
  }));
}

function addActivity(group, items) {
  if (!items || !items.length) return;
  group.activity = [...items.reverse(), ...(Array.isArray(group.activity) ? group.activity : [])].slice(0, MAX_ACTIVITY);
}

/* ── Group shape sent to the client ──────────────────────────── */

function shapeGroup(group, role, me) {
  const data = group.data || { members: [], bills: [], settled: [] };
  const mine = (data.members || []).find((m) => m.userId === me.id) || null;
  const invites = Array.isArray(group.invites) ? group.invites : [];
  return {
    id: group.id,
    name: group.name,
    ownerId: group.ownerId,
    createdAt: group.createdAt,
    updatedAt: group.updatedAt,
    role,
    myMemberId: mine ? mine.id : null,
    data: {
      members: data.members || [],
      bills: data.bills || [],
      settled: data.settled || [],
    },
    users: (group.users || []).map((u) => ({ userId: u.userId, name: u.name, role: u.role, joinedAt: u.joinedAt })),
    invites: role === 'owner' ? invites : [],
    activity: Array.isArray(group.activity) ? group.activity : [],
  };
}

function findMyMember(group, me) {
  return (group.data?.members || []).find((m) => m.userId === me.id) || null;
}

module.exports = function registerSplitRoutes(app, { supa, auth, broadcastChange }) {
  const { readRow, writeRow } = makeSupa(supa);

  /* Read (and on first use, create or migrate) the signed-in user's document. */
  async function ensureMyDoc(me) {
    const raw = await readRow(me.id);
    const doc = normalizeSplitDoc(raw);
    let changed = false;
    /* A user who only joined other people's groups gets no empty personal group. */
    if (!doc.groups.length && !doc.sharedWith.length) {
      const now = new Date().toISOString();
      const cur = curMonth();
      const myName = nameFallback(me);
      const hasLegacy = doc.members.length || doc.bills.length || doc.settled.length;
      let members = sanitizeData({ members: doc.members, bills: [], settled: [] }, null).members;
      const mine = members.find((m) => m.userId === me.id) || members.find((m) => m.name.toLowerCase() === myName.toLowerCase());
      if (mine) {
        if (!mine.userId) mine.userId = me.id;
      } else if (!hasLegacy) {
        members = [{ id: newId('m'), name: myName, userId: me.id }];
      }
      const bills = doc.bills.filter((b) => b && b.title && +b.amount > 0).map((b) => ({
        id: String(b.id || newId('b')),
        title: String(b.title).slice(0, 60),
        amount: round2(+b.amount),
        paidBy: b.paidBy != null ? String(b.paidBy) : (members[0]?.id || ''),
        splitAmong: Array.isArray(b.splitAmong) && b.splitAmong.length ? b.splitAmong.map(String) : members.map((m) => m.id),
        month: MONTH_RE.test(String(b.month || '')) ? b.month : monthOf(b.createdAt || b.id),
        createdAt: String(b.createdAt || (Number(b.id) ? new Date(Number(b.id)).toISOString() : now)).slice(0, 40),
      }));
      const settled = doc.settled.filter((s) => s && +s.amount > 0 && s.fromId != null && s.toId != null).map((s) => ({
        id: String(s.id || newId('s')),
        fromId: String(s.fromId), toId: String(s.toId), amount: round2(+s.amount),
        month: MONTH_RE.test(String(s.month || '')) ? s.month : monthOf(s.at || s.id),
        at: String(s.at || new Date().toISOString()).slice(0, 40),
      }));
      const group = {
        id: crypto.randomUUID(),
        name: 'Rent split',
        ownerId: me.id,
        createdAt: now,
        updatedAt: now,
        data: sanitizeData({ members, bills, settled }, null),
        users: [{ userId: me.id, name: myName, role: 'owner', joinedAt: now }],
        invites: [],
        activity: [{ id: newId('a'), at: now, actorId: me.id, actorName: myName, kind: 'group', text: `${myName} started this split group`, month: cur }],
      };
      doc.groups.push(group);
      changed = true;
    }
    if (changed) await writeRow(me.id, doc);
    return doc;
  }

  /* Find a group the user may access (owned or joined). */
  async function locateGroup(me, groupId) {
    const myDoc = await ensureMyDoc(me);
    const owned = myDoc.groups.find((g) => g.id === groupId);
    if (owned) return { role: 'owner', ownerId: me.id, group: owned, ownerDoc: myDoc, myDoc };
    for (const ref of myDoc.sharedWith) {
      if (ref.groupId !== groupId) continue;
      const ownerDoc = normalizeSplitDoc(await readRow(ref.ownerId));
      const g = ownerDoc.groups.find((x) => x.id === groupId);
      const link = g && (g.users || []).find((u) => u.userId === me.id);
      if (g && link) return { role: 'member', ownerId: ref.ownerId, group: g, ownerDoc, myDoc };
    }
    return null;
  }

  async function allRows() {
    const { data, error } = await supa.from('tenant_private_data').select('owner_id, split_data').limit(2000);
    if (error) throw error;
    return data || [];
  }

  async function findInvite(token) {
    if (!token || String(token).length > 80) return null;
    const rows = await allRows();
    for (const row of rows) {
      const doc = normalizeSplitDoc(row.split_data);
      for (const g of doc.groups) {
        const inv = (g.invites || []).find((i) => i && i.token === token);
        if (inv) return { row, doc, group: g, invite: inv };
      }
    }
    return null;
  }

  async function findAuthUserByEmail(email) {
    const wanted = String(email || '').toLowerCase();
    for (let page = 1; page <= 10; page++) {
      const { data, error } = await supa.auth.admin.listUsers({ page, perPage: 1000 });
      if (error) throw error;
      const users = data?.users || [];
      const hit = users.find((u) => String(u.email || '').toLowerCase() === wanted);
      if (hit) return hit;
      if (users.length < 1000) break;
    }
    return null;
  }

  async function clearPointer(memberUserId, groupId) {
    if (!memberUserId) return;
    try {
      const raw = await readRow(memberUserId);
      if (!raw) return;
      const doc = normalizeSplitDoc(raw);
      const next = doc.sharedWith.filter((x) => x.groupId !== groupId);
      if (next.length === doc.sharedWith.length) return;
      doc.sharedWith = next;
      await writeRow(memberUserId, doc);
    } catch { /* best effort */ }
  }

  /* ── GET /api/split/overview ─────────────────────────────── */
  app.get('/api/split/overview', auth, async (req, res) => {
    try {
      const me = req.user;
      const doc = await ensureMyDoc(me);
      const email = String(me.email || '').trim().toLowerCase();

      const groups = doc.groups.map((g) => shapeGroup(g, 'owner', me));
      const stale = [];
      const sharedCache = new Map([[me.id, doc]]);
      for (const ref of doc.sharedWith.slice(0, MAX_SHARED)) {
        if (ref.ownerId === me.id) { stale.push(ref); continue; }
        let ownerDoc = sharedCache.get(ref.ownerId);
        if (!ownerDoc) {
          ownerDoc = normalizeSplitDoc(await readRow(ref.ownerId));
          sharedCache.set(ref.ownerId, ownerDoc);
        }
        const g = ownerDoc.groups.find((x) => x.id === ref.groupId);
        const link = g && (g.users || []).find((u) => u.userId === me.id);
        if (!g || !link) { stale.push(ref); continue; }
        if (!groups.some((x) => x.id === g.id)) {
          groups.push(shapeGroup(g, link.role === 'owner' ? 'owner' : 'member', me));
        }
      }
      if (stale.length) {
        doc.sharedWith = doc.sharedWith.filter((x) => !stale.includes(x));
        await writeRow(me.id, doc);
      }

      /* Pending requests addressed to my account email. */
      const incoming = [];
      if (email) {
        const rows = await allRows();
        for (const row of rows) {
          if (row.owner_id === me.id) continue;
          const od = normalizeSplitDoc(row.split_data);
          for (const g of od.groups) {
            if ((g.users || []).some((u) => u.userId === me.id)) continue;
            for (const inv of (g.invites || [])) {
              if (inv && inv.status === 'pending' && String(inv.email || '').toLowerCase() === email) {
                incoming.push({
                  token: inv.token,
                  groupId: g.id,
                  groupName: g.name,
                  fromName: inv.createdByName || 'Someone',
                  asName: inv.memberName || nameFallback(me),
                  createdAt: inv.createdAt,
                  memberCount: (g.data?.members || []).length,
                });
              }
            }
          }
        }
        incoming.sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
      }

      res.json({
        me: { id: me.id, name: nameFallback(me), email: me.email || '' },
        groups,
        incoming: incoming.slice(0, 20),
        rentMarks: doc.rentMarks || {},
        month: curMonth(),
      });
    } catch (e) { res.status(500).json({ error: e.message }); }
  });

  /* ── POST /api/split/groups ──────────────────────────────── */
  app.post('/api/split/groups', auth, async (req, res) => {
    try {
      const me = req.user;
      const doc = await ensureMyDoc(me);
      if (doc.groups.length >= MAX_GROUPS) return res.status(400).json({ error: `You can keep up to ${MAX_GROUPS} split groups.` });
      const name = String(req.body?.name || '').trim().slice(0, 50) || 'Rent split';
      const now = new Date().toISOString();
      const myName = nameFallback(me);
      const group = {
        id: crypto.randomUUID(),
        name,
        ownerId: me.id,
        createdAt: now,
        updatedAt: now,
        data: { members: [{ id: newId('m'), name: myName, userId: me.id }], bills: [], settled: [] },
        users: [{ userId: me.id, name: myName, role: 'owner', joinedAt: now }],
        invites: [],
        activity: [{ id: newId('a'), at: now, actorId: me.id, actorName: myName, kind: 'group', text: `${myName} created the group “${name}”`, month: curMonth() }],
      };
      doc.groups.push(group);
      await writeRow(me.id, doc);
      await broadcastChange({ kind: 'split', action: 'group-created', groupId: group.id, actorId: me.id });
      res.status(201).json({ group: shapeGroup(group, 'owner', me) });
    } catch (e) { res.status(500).json({ error: e.message }); }
  });

  /* ── PATCH /api/split/groups/:id (rename, owner only) ────── */
  app.patch('/api/split/groups/:id', auth, async (req, res) => {
    try {
      const found = await locateGroup(req.user, req.params.id);
      if (!found) return res.status(404).json({ error: 'Split group not found.' });
      if (found.role !== 'owner') return res.status(403).json({ error: 'Only the group owner can rename it.' });
      const name = String(req.body?.name || '').trim().slice(0, 50);
      if (!name) return res.status(400).json({ error: 'Enter a group name.' });
      const actor = nameFallback(req.user);
      found.group.name = name;
      found.group.updatedAt = new Date().toISOString();
      addActivity(found.group, [{ kind: 'group', text: `${actor} renamed the group to “${name}”`, month: curMonth(), actorId: req.user.id, actorName: actor }]);
      await writeRow(found.ownerId, found.ownerDoc);
      await broadcastChange({ kind: 'split', action: 'renamed', groupId: found.group.id, actorId: req.user.id, summary: `${actor} renamed the group to “${name}”` });
      res.json({ group: shapeGroup(found.group, found.role, req.user) });
    } catch (e) { res.status(500).json({ error: e.message }); }
  });

  /* ── DELETE /api/split/groups/:id (owner only) ───────────── */
  app.delete('/api/split/groups/:id', auth, async (req, res) => {
    try {
      const found = await locateGroup(req.user, req.params.id);
      if (!found) return res.status(404).json({ error: 'Split group not found.' });
      if (found.role !== 'owner') return res.status(403).json({ error: 'Only the group owner can delete it.' });
      const linkedUserIds = (found.group.users || []).map((u) => u.userId).filter((id) => id && id !== req.user.id);
      found.ownerDoc.groups = found.ownerDoc.groups.filter((g) => g.id !== found.group.id);
      await writeRow(req.user.id, found.ownerDoc);
      await Promise.all(linkedUserIds.map((uid) => clearPointer(uid, found.group.id)));
      await broadcastChange({ kind: 'split', action: 'group-deleted', groupId: found.group.id, actorId: req.user.id });
      res.json({ ok: true });
    } catch (e) { res.status(500).json({ error: e.message }); }
  });

  /* ── PUT /api/split/groups/:id (shared data update) ──────── */
  app.put('/api/split/groups/:id', auth, async (req, res) => {
    try {
      const me = req.user;
      const found = await locateGroup(me, req.params.id);
      if (!found) return res.status(404).json({ error: 'Split group not found.' });
      const group = found.group;
      const nextData = sanitizeData(req.body?.data, group.data);
      const myMember = findMyMember(group, me);
      const actor = myMember?.name || nameFallback(me);

      const beforeUserIds = new Map((group.data.members || []).filter((m) => m.userId).map((m) => [String(m.id), m.userId]));
      const acts = buildActivity(group.data, nextData, actor, me.id, myMember?.id || null);
      group.data = nextData;
      group.updatedAt = new Date().toISOString();
      addActivity(group, acts);

      /* If a linked member was removed, drop their access too. */
      const afterUserIds = new Map((nextData.members || []).filter((m) => m.userId).map((m) => [String(m.id), m.userId]));
      const removedUserIds = [];
      for (const [mid, uid] of beforeUserIds) {
        if (!afterUserIds.has(mid) && uid !== group.ownerId) removedUserIds.push(uid);
      }
      if (removedUserIds.length) {
        const keepOwners = (group.users || []).filter((u) => u.role === 'owner' || u.userId === group.ownerId);
        group.users = [...keepOwners, ...(group.users || []).filter((u) => u.role !== 'owner' && !removedUserIds.includes(u.userId))];
      }
      await writeRow(found.ownerId, found.ownerDoc);
      await Promise.all(removedUserIds.map((uid) => clearPointer(uid, group.id)));

      const summary = acts.length ? acts[acts.length - 1].text : '';
      await broadcastChange({ kind: 'split', action: 'update', groupId: group.id, actorId: me.id, summary });
      res.json({ ok: true, group: shapeGroup(group, found.role, me), summary });
    } catch (e) { res.status(500).json({ error: e.message }); }
  });

  /* ── POST /api/split/groups/:id/invites ──────────────────── */
  app.post('/api/split/groups/:id/invites', auth, async (req, res) => {
    try {
      const me = req.user;
      const found = await locateGroup(me, req.params.id);
      if (!found) return res.status(404).json({ error: 'Split group not found.' });
      const group = found.group;
      if ((group.invites || []).length >= MAX_INVITES) return res.status(400).json({ error: 'Too many invites. Remove an old invite first.' });

      const memberIdIn = req.body?.memberId != null ? String(req.body.memberId) : '';
      const rawName = String(req.body?.name || '').trim().slice(0, 40);
      const email = String(req.body?.email || '').trim().toLowerCase();
      if (email && !EMAIL_RE.test(email)) return res.status(400).json({ error: 'Enter a valid email address.' });
      if (email && email === String(me.email || '').toLowerCase()) return res.status(400).json({ error: 'That is your own email address.' });

      let member = memberIdIn ? (group.data.members || []).find((m) => String(m.id) === memberIdIn) : null;
      if (memberIdIn && !member) return res.status(404).json({ error: 'Member not found in this group.' });
      if (member?.userId) return res.status(400).json({ error: `${member.name} already uses Nivasa and is in this group.` });
      if (!member) {
        if (!rawName) return res.status(400).json({ error: 'Enter the name of the person you want to add.' });
        if ((group.data.members || []).length >= MAX_MEMBERS) return res.status(400).json({ error: `A group can have up to ${MAX_MEMBERS} members.` });
        member = { id: newId('m'), name: rawName };
        group.data.members.push(member);
      }

      if (email) {
        const acc = await findAuthUserByEmail(email);
        if (!acc) return res.status(400).json({ error: 'No Nivasa account uses this email. Clear the email and create a join link to share instead.' });
        if (acc.id === me.id) return res.status(400).json({ error: 'That is your own email address.' });
        if ((group.users || []).some((u) => u.userId === acc.id)) return res.status(400).json({ error: 'That person is already in this group.' });
      }

      const actor = findMyMember(group, me)?.name || nameFallback(me);
      let invite = (group.invites || []).find((i) => i.status === 'pending'
        && String(i.memberId) === String(member.id)
        && String(i.email || '').toLowerCase() === email);
      if (invite) {
        invite.createdAt = new Date().toISOString();
        invite.createdByName = actor;
      } else {
        invite = {
          token: crypto.randomBytes(12).toString('hex'),
          memberId: String(member.id),
          memberName: member.name,
          email,
          status: 'pending',
          createdBy: me.id,
          createdByName: actor,
          createdAt: new Date().toISOString(),
        };
        group.invites = [...(group.invites || []), invite];
      }
      group.updatedAt = new Date().toISOString();
      addActivity(group, [{ kind: 'invite', text: `${actor} invited ${member.name} to join${email ? ' (request sent)' : ' with a link'}`, month: curMonth(), actorId: me.id, actorName: actor }]);
      await writeRow(found.ownerId, found.ownerDoc);
      await broadcastChange({ kind: 'split', action: 'invite', groupId: group.id, actorId: me.id, summary: `${actor} invited ${member.name}` });
      res.status(201).json({ invite, group: shapeGroup(group, found.role, me) });
    } catch (e) { res.status(500).json({ error: e.message }); }
  });

  /* ── DELETE /api/split/groups/:id/invites/:token ─────────── */
  app.delete('/api/split/groups/:id/invites/:token', auth, async (req, res) => {
    try {
      const found = await locateGroup(req.user, req.params.id);
      if (!found) return res.status(404).json({ error: 'Split group not found.' });
      const group = found.group;
      group.invites = (group.invites || []).filter((i) => i.token !== req.params.token);
      group.updatedAt = new Date().toISOString();
      await writeRow(found.ownerId, found.ownerDoc);
      await broadcastChange({ kind: 'split', action: 'invite', groupId: group.id, actorId: req.user.id });
      res.json({ ok: true, group: shapeGroup(group, found.role, req.user) });
    } catch (e) { res.status(500).json({ error: e.message }); }
  });

  /* ── GET /api/split/invite/:token (join link preview) ────── */
  app.get('/api/split/invite/:token', auth, async (req, res) => {
    try {
      const hit = await findInvite(req.params.token);
      if (!hit) return res.status(404).json({ error: 'This invite link is no longer valid.' });
      const { group, invite } = hit;
      const me = req.user;
      const myEmail = String(me.email || '').toLowerCase();
      const alreadyMember = (group.users || []).some((u) => u.userId === me.id);
      const emailMismatch = !!invite.email && invite.email !== myEmail && !alreadyMember;
      res.json({
        token: invite.token,
        groupName: group.name,
        fromName: invite.createdByName || 'Someone',
        asName: invite.memberName || nameFallback(me),
        status: invite.status,
        alreadyMember,
        emailMismatch,
        invitedEmail: emailMismatch ? String(invite.email).replace(/^(.).*(@.*)$/, '$1•••$2') : '',
        memberCount: (group.data?.members || []).length,
        activity: (group.activity || []).slice(0, 3).map((a) => ({ id: a.id, text: a.text, at: a.at })),
      });
    } catch (e) { res.status(500).json({ error: e.message }); }
  });

  /* ── POST /api/split/invite/:token/accept ────────────────── */
  app.post('/api/split/invite/:token/accept', auth, async (req, res) => {
    try {
      const me = req.user;
      const hit = await findInvite(req.params.token);
      if (!hit) return res.status(404).json({ error: 'This invite link is no longer valid.' });
      const { row, doc: ownerDoc, group, invite } = hit;
      const myEmail = String(me.email || '').toLowerCase();
      const existingLink = (group.users || []).find((u) => u.userId === me.id);

      if (existingLink) {
        if (invite.status !== 'accepted') {
          invite.status = 'accepted';
          invite.acceptedAt = new Date().toISOString();
          invite.acceptedBy = me.id;
          await writeRow(row.owner_id, ownerDoc);
        }
        return res.json({ ok: true, group: shapeGroup(group, existingLink.role === 'owner' ? 'owner' : 'member', me), alreadyMember: true });
      }
      if (invite.email && invite.email !== myEmail) return res.status(403).json({ error: 'This request was sent to a different email address. Ask for a new link.' });
      if (invite.status !== 'pending') return res.status(409).json({ error: 'This invite is no longer active. Ask for a new link.' });

      let member = (group.data.members || []).find((m) => String(m.id) === String(invite.memberId));
      if (member && member.userId && member.userId !== me.id) return res.status(409).json({ error: 'This invite was already used by another account.' });
      if (!member) member = (group.data.members || []).find((m) => m.userId === me.id);
      if (!member) {
        if ((group.data.members || []).length >= MAX_MEMBERS) return res.status(400).json({ error: 'This group is full.' });
        member = { id: newId('m'), name: (invite.memberName || nameFallback(me)).slice(0, 40) };
        group.data.members.push(member);
      }
      member.userId = me.id;

      const now = new Date().toISOString();
      group.users = [...(group.users || []).filter((u) => u.userId !== me.id), { userId: me.id, name: member.name, role: 'member', joinedAt: now }];
      invite.status = 'accepted';
      invite.acceptedAt = now;
      invite.acceptedBy = me.id;
      invite.memberId = String(member.id);
      group.updatedAt = now;
      addActivity(group, [{ kind: 'join', text: `${member.name} joined the group`, month: curMonth(), actorId: me.id, actorName: member.name, actorMemberId: member.id }]);
      await writeRow(row.owner_id, ownerDoc);

      /* Pointer in my own row so the group shows up on my account. */
      const myDoc = normalizeSplitDoc(await readRow(me.id));
      /* Drop an untouched auto-created personal group, so a new member
         lands straight in the shared group instead of seeing two groups. */
      if (myDoc.groups.length === 1) {
        const pg = myDoc.groups[0];
        const d = pg.data || {};
        const onlyMe = (d.members || []).length === 1 && d.members[0].userId === me.id;
        const untouched = (d.bills || []).length === 0 && (d.settled || []).length === 0
          && (pg.invites || []).length === 0 && (pg.users || []).length === 1
          && (pg.activity || []).length <= 1;
        if (onlyMe && untouched) myDoc.groups = [];
      }
      if (!myDoc.sharedWith.some((x) => x.groupId === group.id)) {
        myDoc.sharedWith.push({ groupId: group.id, ownerId: row.owner_id });
        if (myDoc.sharedWith.length > MAX_SHARED) myDoc.sharedWith = myDoc.sharedWith.slice(-MAX_SHARED);
      }
      await writeRow(me.id, myDoc);

      await broadcastChange({ kind: 'split', action: 'joined', groupId: group.id, actorId: me.id, summary: `${member.name} joined ${group.name}` });
      res.json({ ok: true, group: shapeGroup(group, 'member', me) });
    } catch (e) { res.status(500).json({ error: e.message }); }
  });

  /* ── POST /api/split/invite/:token/decline ───────────────── */
  app.post('/api/split/invite/:token/decline', auth, async (req, res) => {
    try {
      const me = req.user;
      const hit = await findInvite(req.params.token);
      if (!hit) return res.status(404).json({ error: 'This invite link is no longer valid.' });
      const { row, doc: ownerDoc, group, invite } = hit;
      if (invite.email && invite.email !== String(me.email || '').toLowerCase()) {
        return res.status(403).json({ error: 'This request was sent to a different email address.' });
      }
      if (invite.status === 'pending') {
        invite.status = 'declined';
        invite.declinedAt = new Date().toISOString();
        group.updatedAt = new Date().toISOString();
        await writeRow(row.owner_id, ownerDoc);
        await broadcastChange({ kind: 'split', action: 'invite', groupId: group.id, actorId: me.id });
      }
      res.json({ ok: true });
    } catch (e) { res.status(500).json({ error: e.message }); }
  });

  /* ── Landlord rent marks (month-wise received / pending) ─── */

  /* POST /api/landlord/rent-marks — mark one accepted tenant's rent
     for one month as received (paid: true) or pending (paid: false). */
  app.post('/api/landlord/rent-marks', auth, async (req, res) => {
    try {
      const me = req.user;
      const { key, listingId, enquiryId, tenant, month, amount, paid } = req.body || {};
      const cleanKey = String(key || '').slice(0, 160);
      if (!cleanKey || !MONTH_RE.test(String(month || ''))) return res.status(400).json({ error: 'Invalid rent month.' });
      const raw = await readRow(me.id);
      const doc = normalizeSplitDoc(raw);
      const marks = { ...(doc.rentMarks || {}) };
      if (paid) {
        marks[cleanKey] = {
          listingId: +listingId || null,
          enquiryId: +enquiryId || null,
          tenant: String(tenant || '').slice(0, 80),
          month,
          amount: round2(+amount || 0),
          at: new Date().toISOString(),
          by: me.id,
          byName: nameFallback(me),
        };
      } else {
        delete marks[cleanKey];
      }
      doc.rentMarks = marks;
      await writeRow(me.id, doc);
      await broadcastChange({ kind: 'rent', action: paid ? 'paid' : 'pending', userId: me.id, month, summary: paid ? `Rent marked received for ${monthLabel(month)}` : `Rent marked pending for ${monthLabel(month)}` });
      res.json({ ok: true, marks });
    } catch (e) { res.status(500).json({ error: e.message }); }
  });

  app.get('/api/landlord/rent-marks', auth, async (req, res) => {
    try {
      const raw = await readRow(req.user.id);
      const doc = normalizeSplitDoc(raw);
      res.json({ marks: doc.rentMarks || {} });
    } catch (e) { res.status(500).json({ error: e.message }); }
  });

  /* ── Legacy /api/tenant/split helpers (old installed apps) ── */
  async function legacyGet(me) {
    const doc = await ensureMyDoc(me);
    const first = doc.groups[0];
    return first ? first.data : { members: doc.members, bills: doc.bills, settled: doc.settled };
  }

  async function legacyPut(me, split) {
    if (!split || !Array.isArray(split.members) || !Array.isArray(split.bills)) {
      const err = new Error('Invalid shared-expense data.');
      err.status = 400;
      throw err;
    }
    const doc = await ensureMyDoc(me);
    const first = doc.groups[0];
    const prev = first ? first.data : null;
    const merged = { ...split, settled: Array.isArray(split.settled) ? split.settled : (prev?.settled || []) };
    first.data = sanitizeData(merged, prev);
    first.updatedAt = new Date().toISOString();
    await writeRow(me.id, doc);
  }

  app.locals.splitLegacy = { legacyGet, legacyPut };
};
