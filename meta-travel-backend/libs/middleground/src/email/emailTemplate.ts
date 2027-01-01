import { EmailVerificationType } from '../entities/emailCaptcha.entity';

const TITLES: Record<EmailVerificationType, string> = {
  [EmailVerificationType.register]: '注册验证',
  [EmailVerificationType.reset_password]: '重置密码',
  [EmailVerificationType.bind_email]: '绑定邮箱',
  [EmailVerificationType.login]: '登录验证',
};

export function buildEmailTemplate({
  type,
  code,
  fromName,
}: {
  type: EmailVerificationType;
  code: string;
  fromName: string;
}): { subject: string; text: string; html: string } {
  const title = TITLES[type] || '邮箱验证';
  const subject = `【${fromName}】${title}验证码 ${code}`;
  const text = `${title}验证码：${code}\n验证码 5 分钟内有效，请勿转发他人。\n如非本人操作，请忽略本邮件。`;
  const html = `<!doctype html><html><body style="margin:0;padding:32px;background:#f6f7f9;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;color:#1f2937">
<div style="max-width:480px;margin:0 auto;background:#fff;border-radius:16px;padding:32px">
<h2 style="margin:0 0 8px;font-size:20px">${escapeHtml(title)}</h2>
<p style="margin:0 0 24px;font-size:14px;color:#6b7280">${escapeHtml(fromName)} · 请使用以下验证码完成验证</p>
<div style="display:inline-block;padding:14px 28px;background:#eaf7f0;border-radius:10px;font-size:30px;font-weight:700;letter-spacing:8px;color:#137a4b">${code}</div>
<p style="margin:24px 0 0;font-size:13px;color:#6b7280">验证码 5 分钟内有效，请勿转发他人。如非本人操作，请忽略本邮件。</p>
</div></body></html>`;
  return { subject, text, html };
}

function escapeHtml(input: string): string {
  return input.replace(/[&<>"']/g, (char) =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char] || char,
  );
}
