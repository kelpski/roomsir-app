import { env } from '../env';
import { one, q } from '../db';

/** Tiny branded email layout. Content strings are escaped. */
const esc = (s: string) => s.replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]!);

export interface EmailContent {
  subject: string;
  heading: string;
  paragraphs: string[];
  rows?: [string, string][];
  cta?: { label: string; url: string };
  footnote?: string;
}

export function renderEmail(m: EmailContent): { html: string; text: string } {
  const rows = (m.rows ?? [])
    .map(([k, v]) => `<tr><td style="padding:6px 0;color:#5f6b69">${esc(k)}</td><td style="padding:6px 0;text-align:right;color:#151b1c">${esc(v)}</td></tr>`)
    .join('');
  const html = `<!doctype html><html><body style="margin:0;background:#f7f5ef;font-family:Manrope,Segoe UI,Arial,sans-serif">
<table role="presentation" width="100%" cellspacing="0" cellpadding="0"><tr><td align="center" style="padding:32px 16px">
<table role="presentation" width="560" cellspacing="0" cellpadding="0" style="max-width:560px;background:#ffffff;border-radius:18px;padding:32px">
<tr><td style="font-family:Georgia,serif;font-size:22px;color:#123f3c;padding-bottom:20px">roomsir</td></tr>
<tr><td style="font-size:22px;font-weight:700;color:#151b1c;padding-bottom:12px">${esc(m.heading)}</td></tr>
${m.paragraphs.map((p) => `<tr><td style="font-size:15px;line-height:1.6;color:#3e4a49;padding-bottom:12px">${esc(p)}</td></tr>`).join('')}
${rows ? `<tr><td><table width="100%" style="font-size:14px;border-top:1px solid #e6e2d8;margin-top:8px">${rows}</table></td></tr>` : ''}
${m.cta ? `<tr><td style="padding-top:20px"><a href="${esc(m.cta.url)}" style="display:inline-block;background:#123f3c;color:#f7f5ef;padding:12px 22px;border-radius:999px;text-decoration:none;font-weight:600">${esc(m.cta.label)}</a></td></tr>` : ''}
<tr><td style="font-size:12px;color:#8a9492;padding-top:28px">${esc(m.footnote ?? 'Roomsir — Travel lighter. Stay better.')}</td></tr>
</table></td></tr></table></body></html>`;
  const text = [m.heading, '', ...m.paragraphs, '', ...(m.rows ?? []).map(([k, v]) => `${k}: ${v}`), m.cta ? `\n${m.cta.label}: ${m.cta.url}` : ''].join('\n');
  return { html, text };
}

/** Writes to the outbox and delivers through Resend when configured (otherwise logged). */
export async function sendEmail(to: string, template: string, content: EmailContent, outboxId?: string) {
  const { html, text } = renderEmail(content);
  const row =
    (outboxId && (await one<any>('SELECT * FROM email_outbox WHERE id=$1', [outboxId]))) ||
    (await one<any>(
      `INSERT INTO email_outbox(to_email, subject, html, text_body, template) VALUES ($1,$2,$3,$4,$5) RETURNING *`,
      [to, content.subject, html, text, template],
    ));
  if (row.status === 'sent' || row.status === 'logged') return;
  if (!env.RESEND_API_KEY) {
    await q(`UPDATE email_outbox SET status='logged', sent_at=now() WHERE id=$1`, [row.id]);
    if (env.NODE_ENV === 'development') console.log(`[email:${template}] → ${to}: ${content.subject}${content.cta ? ` (${content.cta.url})` : ''}`);
    return;
  }
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, 'Content-Type': 'application/json', 'Idempotency-Key': row.id },
    body: JSON.stringify({ from: env.EMAIL_FROM, to, subject: content.subject, html, text }),
  });
  if (!res.ok) {
    const err = await res.text();
    await q(`UPDATE email_outbox SET status='failed', error=$2 WHERE id=$1`, [row.id, err.slice(0, 1000)]);
    throw new Error(`Email delivery failed: ${res.status}`);
  }
  const data: any = await res.json();
  await q(`UPDATE email_outbox SET status='sent', provider_ref=$2, sent_at=now() WHERE id=$1`, [row.id, data?.id ?? null]);
}
