import { escapeHtml, sanitizeHeader, getCategoryLabel } from "./html-utils";

export interface SupportEmailData {
  referenceId: string;
  name: string;
  email: string;
  category: string;
  subject: string;
  description: string;
  diagnostics?: {
    appVersion?: string;
    userAgent?: string;
    screenResolution?: string;
    timestamp?: string;
    theme?: string;
    locale?: string;
  };
  submittedAt?: string;
}

export function buildSupportAdminEmail(data: SupportEmailData): {
  html: string;
  text: string;
  subject: string;
} {
  const safeRef = escapeHtml(data.referenceId);
  const safeName = escapeHtml(data.name);
  const safeEmail = escapeHtml(data.email);
  const safeCategory = escapeHtml(getCategoryLabel(data.category));
  const safeSubject = escapeHtml(data.subject);
  const formattedDescription = escapeHtml(data.description).replace(/\n/g, "<br />");
  const dateStr = data.submittedAt || new Date().toUTCString();

  const replyMailto = `mailto:${encodeURIComponent(data.email)}?subject=${encodeURIComponent(
    `Re: [${data.referenceId}] ${data.subject}`
  )}`;

  const subjectHeader = sanitizeHeader(
    `[FinSpace Support] [${getCategoryLabel(data.category)}] ${data.subject} (Ref: ${data.referenceId})`
  );

  let diagnosticsHtml = "";
  let diagnosticsText = "";

  if (data.diagnostics && Object.keys(data.diagnostics).length > 0) {
    const d = data.diagnostics;
    diagnosticsHtml = `
      <div style="margin-top: 24px; padding: 16px; background-color: #F8F9FA; border: 1px solid #E5E7EB; border-radius: 8px;">
        <p style="margin: 0 0 10px 0; font-size: 11px; font-weight: 700; color: #4B5563; text-transform: uppercase; letter-spacing: 0.05em; font-family: monospace;">
          Client Environment Diagnostics
        </p>
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="font-size: 12px; color: #374151; font-family: monospace;">
          ${d.appVersion ? `<tr><td style="padding: 3px 0; color: #6B7280; width: 120px;">App Version:</td><td style="padding: 3px 0;">${escapeHtml(d.appVersion)}</td></tr>` : ""}
          ${d.screenResolution ? `<tr><td style="padding: 3px 0; color: #6B7280;">Viewport:</td><td style="padding: 3px 0;">${escapeHtml(d.screenResolution)}</td></tr>` : ""}
          ${d.theme ? `<tr><td style="padding: 3px 0; color: #6B7280;">Theme Mode:</td><td style="padding: 3px 0;">${escapeHtml(d.theme)}</td></tr>` : ""}
          ${d.locale ? `<tr><td style="padding: 3px 0; color: #6B7280;">Locale:</td><td style="padding: 3px 0;">${escapeHtml(d.locale)}</td></tr>` : ""}
          ${d.userAgent ? `<tr><td style="padding: 3px 0; color: #6B7280; vertical-align: top;">User Agent:</td><td style="padding: 3px 0; word-break: break-all;">${escapeHtml(d.userAgent)}</td></tr>` : ""}
        </table>
      </div>
    `;

    diagnosticsText = `
--- Technical Diagnostics ---
App Version: ${d.appVersion || "N/A"}
Viewport: ${d.screenResolution || "N/A"}
Theme: ${d.theme || "N/A"}
Locale: ${d.locale || "N/A"}
User Agent: ${d.userAgent || "N/A"}
`;
  }

  const html = `
<!DOCTYPE html PUBLIC "-//W3C//DTD XHTML 1.0 Transitional//EN" "http://www.w3.org/TR/xhtml1/DTD/xhtml1-transitional.dtd">
<html xmlns="http://www.w3.org/1999/xhtml" lang="en">
<head>
  <meta http-equiv="Content-Type" content="text/html; charset=UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(subjectHeader)}</title>
</head>
<body style="margin: 0; padding: 0; background-color: #F5F4F0; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; color: #111111;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background-color: #F5F4F0; padding: 32px 16px;">
    <tr>
      <td align="center">
        <!-- Main Card Container -->
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width: 600px; background-color: #FFFFFF; border: 1px solid #E5E7EB; border-radius: 12px; overflow: hidden; box-shadow: 0 4px 12px rgba(0, 0, 0, 0.03);">
          
          <!-- Header Bar -->
          <tr>
            <td style="padding: 24px 32px; border-bottom: 1px solid #F0EFEA; background-color: #FFFFFF;">
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
                <tr>
                  <td align="left">
                    <span style="font-size: 18px; font-weight: 700; letter-spacing: -0.02em; color: #111111;">FinSpace</span>
                    <span style="font-size: 11px; font-weight: 600; text-transform: uppercase; letter-spacing: 0.08em; color: #2457D6; margin-left: 8px;">Support Desk</span>
                  </td>
                  <td align="right">
                    <span style="display: inline-block; padding: 4px 10px; font-size: 11px; font-family: monospace; font-weight: 600; background-color: #EFF4FE; color: #2457D6; border-radius: 6px; border: 1px solid #DBE7FD;">
                      ${safeRef}
                    </span>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- Main Body -->
          <tr>
            <td style="padding: 32px;">
              
              <!-- Sender Metadata Grid -->
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-bottom: 24px; border-collapse: separate; border-spacing: 0; background-color: #F9FAFB; border: 1px solid #E5E7EB; border-radius: 8px;">
                <tr>
                  <td style="padding: 12px 16px; border-bottom: 1px solid #E5E7EB; width: 30%; font-size: 12px; color: #6B7280; font-weight: 500;">Sender:</td>
                  <td style="padding: 12px 16px; border-bottom: 1px solid #E5E7EB; font-size: 13px; color: #111111; font-weight: 600;">
                    ${safeName}
                  </td>
                </tr>
                <tr>
                  <td style="padding: 12px 16px; border-bottom: 1px solid #E5E7EB; font-size: 12px; color: #6B7280; font-weight: 500;">Email:</td>
                  <td style="padding: 12px 16px; border-bottom: 1px solid #E5E7EB; font-size: 13px; color: #2457D6;">
                    <a href="mailto:${safeEmail}" style="color: #2457D6; text-decoration: none; font-weight: 500;">${safeEmail}</a>
                  </td>
                </tr>
                <tr>
                  <td style="padding: 12px 16px; border-bottom: 1px solid #E5E7EB; font-size: 12px; color: #6B7280; font-weight: 500;">Category:</td>
                  <td style="padding: 12px 16px; border-bottom: 1px solid #E5E7EB; font-size: 13px; color: #111111;">
                    <span style="display: inline-block; padding: 2px 8px; font-size: 11px; font-weight: 500; background-color: #E5E7EB; color: #374151; border-radius: 4px;">
                      ${safeCategory}
                    </span>
                  </td>
                </tr>
                <tr>
                  <td style="padding: 12px 16px; font-size: 12px; color: #6B7280; font-weight: 500;">Submitted:</td>
                  <td style="padding: 12px 16px; font-size: 12px; color: #4B5563;">${escapeHtml(dateStr)}</td>
                </tr>
              </table>

              <!-- Message Card -->
              <div style="margin-bottom: 24px;">
                <h3 style="margin: 0 0 12px 0; font-size: 16px; font-weight: 700; color: #111111; letter-spacing: -0.01em;">
                  ${safeSubject}
                </h3>
                <div style="padding: 18px; background-color: #FFFFFF; border: 1px solid #E5E7EB; border-radius: 8px; font-size: 14px; line-height: 1.6; color: #374151;">
                  ${formattedDescription}
                </div>
              </div>

              <!-- Diagnostics Box (If applicable) -->
              ${diagnosticsHtml}

              <!-- Direct Action Button -->
              <div style="margin-top: 32px; text-align: center;">
                <a href="${replyMailto}" style="display: inline-block; padding: 12px 28px; background-color: #2457D6; color: #FFFFFF; font-size: 13px; font-weight: 600; text-decoration: none; border-radius: 8px; box-shadow: 0 2px 4px rgba(36, 87, 214, 0.2);">
                  Reply to ${safeName} &rarr;
                </a>
                <p style="margin: 8px 0 0 0; font-size: 11px; color: #9CA3AF;">
                  Or reply directly to this notification email.
                </p>
              </div>

            </td>
          </tr>

          <!-- Footer -->
          <tr>
            <td style="padding: 20px 32px; background-color: #F9FAFB; border-top: 1px solid #E5E7EB; text-align: center; font-size: 11px; color: #9CA3AF;">
              FinSpace Wealth Management Platform &bull; Concierge Help Desk
            </td>
          </tr>

        </table>
      </td>
    </tr>
  </table>
</body>
</html>
  `.trim();

  const text = `
=== FinSpace Support Inquiry ===
Reference ID: ${data.referenceId}
Category: ${getCategoryLabel(data.category)}
Date: ${dateStr}

From: ${data.name} <${data.email}>
Subject: ${data.subject}

--- Message ---
${data.description}
${diagnosticsText}
---
Reply to user: ${data.email}
`.trim();

  return { html, text, subject: subjectHeader };
}
