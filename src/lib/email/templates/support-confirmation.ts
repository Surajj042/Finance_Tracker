import { escapeHtml, sanitizeHeader, getCategoryLabel } from "./html-utils";
import { SupportEmailData } from "./support-admin";

export function buildSupportConfirmationEmail(data: SupportEmailData): {
  html: string;
  text: string;
  subject: string;
} {
  const safeRef = escapeHtml(data.referenceId);
  const safeName = escapeHtml(data.name);
  const safeCategory = escapeHtml(getCategoryLabel(data.category));
  const safeSubject = escapeHtml(data.subject);
  const formattedDescription = escapeHtml(data.description).replace(/\n/g, "<br />");
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || "https://finspace.app";

  const subjectHeader = sanitizeHeader(
    `We received your request: ${data.subject} [Ref: ${data.referenceId}]`
  );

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
                    <span style="font-size: 11px; font-weight: 600; text-transform: uppercase; letter-spacing: 0.08em; color: #2457D6; margin-left: 8px;">Concierge</span>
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
              
              <!-- Greeting & Status -->
              <h2 style="margin: 0 0 12px 0; font-size: 20px; font-weight: 600; color: #111111; letter-spacing: -0.01em;">
                We&apos;ve received your request
              </h2>
              <p style="margin: 0 0 24px 0; font-size: 14px; line-height: 1.6; color: #4B5563;">
                Hello ${safeName}, thank you for reaching out to FinSpace Concierge Support. Your inquiry has been routed to our core team under Reference ID <strong>${safeRef}</strong>.
              </p>

              <!-- Expectation Banner -->
              <div style="margin-bottom: 28px; padding: 14px 16px; background-color: #F8F9FA; border-left: 3px solid #2457D6; border-radius: 4px;">
                <p style="margin: 0; font-size: 13px; color: #374151; line-height: 1.5;">
                  <strong>Response Expectation:</strong> We review inquiries promptly and typically respond within <strong>24 hours</strong> on business days.
                </p>
              </div>

              <!-- Summary Card -->
              <div style="margin-bottom: 24px; border: 1px solid #E5E7EB; border-radius: 8px; overflow: hidden;">
                <div style="padding: 10px 16px; background-color: #F9FAFB; border-bottom: 1px solid #E5E7EB;">
                  <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
                    <tr>
                      <td style="font-size: 11px; font-weight: 600; text-transform: uppercase; color: #6B7280; letter-spacing: 0.05em;">
                        Your Submitted Inquiry
                      </td>
                      <td align="right" style="font-size: 11px; color: #374151;">
                        <span style="background-color: #E5E7EB; padding: 2px 6px; border-radius: 4px;">${safeCategory}</span>
                      </td>
                    </tr>
                  </table>
                </div>
                <div style="padding: 16px;">
                  <div style="font-size: 14px; font-weight: 600; color: #111111; margin-bottom: 8px;">
                    ${safeSubject}
                  </div>
                  <div style="font-size: 13px; line-height: 1.6; color: #4B5563;">
                    ${formattedDescription}
                  </div>
                </div>
              </div>

              <p style="margin: 0 0 8px 0; font-size: 13px; line-height: 1.5; color: #6B7280;">
                If you have additional context or screenshots to add, simply reply directly to this email.
              </p>

            </td>
          </tr>

          <!-- Footer -->
          <tr>
            <td style="padding: 24px 32px; background-color: #F9FAFB; border-top: 1px solid #E5E7EB; text-align: center; font-size: 12px; color: #6B7280;">
              <p style="margin: 0 0 8px 0;">
                <a href="${siteUrl}" style="color: #2457D6; text-decoration: none; font-weight: 500;">Visit FinSpace</a>
                &nbsp;&bull;&nbsp;
                <a href="${siteUrl}/privacy" style="color: #6B7280; text-decoration: none;">Privacy Policy</a>
                &nbsp;&bull;&nbsp;
                <a href="${siteUrl}/help" style="color: #6B7280; text-decoration: none;">Help & Support</a>
              </p>
              <p style="margin: 0; font-size: 11px; color: #9CA3AF;">
                FinSpace protects your financial privacy. We never sell or broker personal wealth data.
              </p>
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
Hello ${data.name},

We have received your support inquiry regarding "${data.subject}" (Reference: ${data.referenceId}).

Category: ${getCategoryLabel(data.category)}
Response Expectation: Typically within 24 hours on business days.

--- Your Message ---
${data.description}
---

If you have additional context to share, simply reply directly to this email.

Best regards,
FinSpace Concierge Team
${siteUrl}
`.trim();

  return { html, text, subject: subjectHeader };
}
