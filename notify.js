/* Enquiry notifications: email through Brevo or Resend, WhatsApp through Sent.
   Every send is best-effort. A missing key or a provider error is logged and
   never fails the API request that triggered it.

   Email provider: Brevo is used first when BREVO_API_KEY is set (free plan,
   300 emails/day, needs only a verified sender email). Resend is the fallback.
   WhatsApp: Sent API is optional. When it is not set, the app shows free
   "Message on WhatsApp" buttons that open WhatsApp with a ready text.

   Environment variables:
     BREVO_API_KEY                       Brevo API key (free email, used first)
     BREVO_FROM                          Verified Brevo sender, e.g. "Nivasa <you@gmail.com>"
     RESEND_API_KEY                      Resend API key (fallback email)
     RESEND_FROM                         Verified sender, e.g. "Nivasa <hello@yourdomain.com>"
     SENT_API_KEY                        Sent API key (WhatsApp)
     SENT_WA_TEMPLATE_ENQUIRY_SENT       WhatsApp template slug sent to the tenant after an enquiry
     SENT_WA_TEMPLATE_ENQUIRY_RECEIVED   WhatsApp template slug sent to the landlord for a new enquiry
     SENT_WA_TEMPLATE_ENQUIRY_UPDATE     WhatsApp template slug sent to the tenant after accept/decline
     APP_URL                             Public site URL used in email links
*/

const appUrl = () => (process.env.APP_URL || 'https://nivasa-tau.vercel.app').replace(/\/$/, '');
const resendFrom = () => process.env.RESEND_FROM || 'Nivasa <onboarding@resend.dev>';
const brevoFrom = () => process.env.BREVO_FROM || process.env.EMAIL_FROM || 'Nivasa <noreply@example.com>';

/* "Name <email>" -> { name, email } */
function parseAddress(value) {
  const raw = String(value || '').trim();
  const m = raw.match(/^(.*)<([^>]+)>\s*$/);
  if (m) return { name: (m[1] || '').trim().replace(/^"|"$/g, '') || 'Nivasa', email: m[2].trim() };
  return { name: 'Nivasa', email: raw };
}
const waTemplates = () => ({
  enquirySent: process.env.SENT_WA_TEMPLATE_ENQUIRY_SENT || 'enquiry_sent',
  enquiryReceived: process.env.SENT_WA_TEMPLATE_ENQUIRY_RECEIVED || 'new_enquiry',
  enquiryUpdate: process.env.SENT_WA_TEMPLATE_ENQUIRY_UPDATE || 'enquiry_update',
});

function esc(value) {
  return String(value == null ? '' : value)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

/* Indian numbers are stored as 10 digits or with +91. Return E.164 or ''. */
function toE164(phone) {
  const d = String(phone || '').replace(/\D/g, '');
  if (!d) return '';
  if (d.length === 10) return '+91' + d;
  if (d.length === 11 && d.startsWith('0')) return '+91' + d.slice(1);
  if (d.length === 12 && d.startsWith('91')) return '+' + d;
  if (d.length >= 10 && d.length <= 15) return '+' + d;
  return '';
}

async function postJson(url, headers, body, label) {
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...headers },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) {
      const text = await res.text().catch(() => '');
      console.warn(`${label} failed (${res.status}): ${String(text).slice(0, 300)}`);
      return false;
    }
    return true;
  } catch (e) {
    console.warn(`${label} error:`, e.message);
    return false;
  }
}

async function sendEmail({ to, subject, html, text }) {
  if (!to) return false;
  const brevoKey = process.env.BREVO_API_KEY;
  if (brevoKey) {
    return postJson('https://api.brevo.com/v3/smtp/email', { 'api-key': brevoKey }, {
      sender: parseAddress(brevoFrom()),
      to: [{ email: to }],
      subject,
      htmlContent: html,
      textContent: text,
    }, 'notify:brevo');
  }
  const key = process.env.RESEND_API_KEY;
  if (!key) return false;
  return postJson('https://api.resend.com/emails', { Authorization: 'Bearer ' + key }, {
    from: resendFrom(), to: [to], subject, html, text,
  }, 'notify:email');
}

async function sendWhatsApp({ to, template, parameters }) {
  const key = process.env.SENT_API_KEY;
  const phone = toE164(to);
  if (!key || !phone) return false;
  return postJson('https://api.sent.dm/v3/messages', { 'x-api-key': key }, {
    to: [phone],
    channel: ['whatsapp'],
    template: { slug: template, parameters: parameters || {} },
  }, 'notify:whatsapp');
}

function emailHtml({ heading, intro, rows, cta }) {
  const rowsHtml = (rows || []).map(([k, v]) => (
    `<tr><td style="padding:6px 10px 6px 0;color:#6b6b6b;font-size:13px;width:110px;vertical-align:top">${esc(k)}</td>` +
    `<td style="padding:6px 0;color:#1c2b24;font-size:13px;font-weight:600;word-break:break-word">${esc(v)}</td></tr>`
  )).join('');
  return `<!doctype html><html><body style="margin:0;padding:0;background:#F5EFE6;font-family:Arial,Helvetica,sans-serif">
<div style="max-width:560px;margin:0 auto;padding:24px 16px">
  <div style="background:#1F3A2E;border-radius:16px 16px 0 0;padding:20px 24px;color:#F5EFE6;font-size:20px;font-weight:700;letter-spacing:.3px">nivasa.</div>
  <div style="background:#ffffff;border-radius:0 0 16px 16px;padding:24px">
    <h1 style="margin:0 0 10px;font-size:20px;color:#1F3A2E">${esc(heading)}</h1>
    <p style="margin:0 0 16px;font-size:14px;line-height:1.6;color:#3d4a44">${intro}</p>
    ${rowsHtml ? `<table style="width:100%;border-collapse:collapse;margin:0 0 18px">${rowsHtml}</table>` : ''}
    <a href="${esc(cta.url)}" style="display:inline-block;background:#1F3A2E;color:#F5EFE6;text-decoration:none;padding:11px 18px;border-radius:10px;font-size:14px;font-weight:600">${esc(cta.label)}</a>
  </div>
  <p style="margin:14px 4px 0;font-size:11px;color:#8a8a8a;line-height:1.5">You received this email because of activity on your Nivasa account.</p>
</div></body></html>`;
}

function place(listing) {
  const title = listing?.title || 'the property';
  const loc = listing?.locality ? ` (${listing.locality})` : '';
  return { title, loc };
}

/* New enquiry: tenant gets a confirmation, landlord gets the enquiry details. */
async function notifyEnquiryCreated({ tenant, landlord, listing, enquiry }) {
  const { title, loc } = place(listing);
  const app = appUrl();
  const tpl = waTemplates();
  const tenantName = tenant.name || 'there';
  const landlordName = landlord.name || 'there';

  const tenantEmail = {
    to: tenant.email,
    subject: `Your enquiry for ${title} was sent`,
    html: emailHtml({
      heading: 'Enquiry sent',
      intro: `Hi ${esc(tenantName)}, your enquiry for <strong>${esc(title)}</strong>${esc(loc)} was sent to the owner. We will email and message you when the owner accepts or declines it.`,
      rows: [['Property', title], ['Owner', landlord.name || 'Owner'], ['Your message', enquiry.message || '—']],
      cta: { label: 'View in Nivasa', url: app + '/profile' },
    }),
    text: `Hi ${tenantName}, your enquiry for ${title}${loc} was sent to the owner. We will tell you when the owner accepts or declines it.`,
  };
  const tenantWa = { to: tenant.phone, template: tpl.enquirySent, parameters: { name: tenantName, listing: title } };

  const landlordEmail = {
    to: landlord.email,
    subject: `New enquiry for ${title}`,
    html: emailHtml({
      heading: 'New enquiry received',
      intro: `Hi ${esc(landlordName)}, <strong>${esc(enquiry.name)}</strong> sent an enquiry for <strong>${esc(title)}</strong>${esc(loc)}. Open Nivasa to accept or decline it.`,
      rows: [['Tenant', enquiry.name], ['Phone', enquiry.phone], ['Property', title], ['Message', enquiry.message || '—']],
      cta: { label: 'Accept or decline', url: app + '/landlord/enquiries' },
    }),
    text: `Hi ${landlordName}, ${enquiry.name} (${enquiry.phone}) sent an enquiry for ${title}${loc}. Accept or decline it in Nivasa: ${app}/landlord/enquiries`,
  };
  const landlordWa = {
    to: landlord.phone, template: tpl.enquiryReceived,
    parameters: { name: landlordName, listing: title, tenant: enquiry.name },
  };

  await Promise.allSettled([
    sendEmail(tenantEmail), sendWhatsApp(tenantWa),
    sendEmail(landlordEmail), sendWhatsApp(landlordWa),
  ]);
}

/* Accept or decline: only the tenant is notified. */
async function notifyEnquiryStatus({ status, tenant, listing }) {
  const accepted = status === 'accepted';
  const { title, loc } = place(listing);
  const app = appUrl();
  const tpl = waTemplates();
  const tenantName = tenant.name || 'there';
  const verdict = accepted ? 'accepted' : 'declined';

  const email = {
    to: tenant.email,
    subject: `Your enquiry for ${title} was ${verdict}`,
    html: emailHtml({
      heading: accepted ? 'Your enquiry was accepted' : 'Your enquiry was declined',
      intro: accepted
        ? `Hi ${esc(tenantName)}, good news. The owner <strong>accepted</strong> your enquiry for <strong>${esc(title)}</strong>${esc(loc)}. Open Nivasa to see the owner's contact details and take the next step.`
        : `Hi ${esc(tenantName)}, the owner <strong>declined</strong> your enquiry for <strong>${esc(title)}</strong>${esc(loc)}. You can keep looking for other homes on Nivasa.`,
      rows: [['Property', title], ['Status', accepted ? 'Accepted' : 'Declined']],
      cta: { label: 'View in Nivasa', url: app + '/profile' },
    }),
    text: accepted
      ? `Hi ${tenantName}, the owner accepted your enquiry for ${title}${loc}. Open Nivasa to see the owner's contact details.`
      : `Hi ${tenantName}, the owner declined your enquiry for ${title}${loc}. You can keep looking for other homes on Nivasa.`,
  };
  const wa = { to: tenant.phone, template: tpl.enquiryUpdate, parameters: { name: tenantName, listing: title, status: verdict } };

  await Promise.allSettled([sendEmail(email), sendWhatsApp(wa)]);
}

function notificationConfig() {
  const emailProvider = process.env.BREVO_API_KEY ? 'brevo' : (process.env.RESEND_API_KEY ? 'resend' : null);
  return {
    email: !!emailProvider,
    emailProvider,
    whatsapp: !!process.env.SENT_API_KEY,
    whatsappFreeLink: true,
  };
}

module.exports = { notifyEnquiryCreated, notifyEnquiryStatus, notificationConfig, toE164 };
