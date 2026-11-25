import { Resend } from "resend";
import {
  SupportEmailData,
  buildSupportAdminEmail,
} from "./templates/support-admin";
import { buildSupportConfirmationEmail } from "./templates/support-confirmation";

export interface SendSupportEmailResult {
  success: boolean;
  simulated?: boolean;
  adminSent: boolean;
  userSent: boolean;
  error?: string;
}

/**
 * Sends support ticket notification to admin inbox and confirmation to the user.
 * Employs Promise.allSettled so a failure in user auto-reply never blocks the admin alert.
 */
export async function sendSupportEmails(
  data: SupportEmailData
): Promise<SendSupportEmailResult> {
  const apiKey = process.env.RESEND_API_KEY?.trim();
  const fromEmail =
    process.env.SUPPORT_FROM_EMAIL?.trim() || "FinSpace Support <onboarding@resend.dev>";
  const inboxEmail =
    process.env.SUPPORT_INBOX_EMAIL?.trim() || "support@finspace.com";

  const adminContent = buildSupportAdminEmail(data);
  const userContent = buildSupportConfirmationEmail(data);

  // If Resend API key is not configured, run in development simulation mode
  if (!apiKey) {
    console.info(
      `[Support Email: Simulated Delivery]
--------------------------------------------------
Ticket: ${data.referenceId}
From: ${data.name} <${data.email}>
Admin Inbox Destination: ${inboxEmail}
Admin Subject: ${adminContent.subject}
User Confirmation Subject: ${userContent.subject}
(Set RESEND_API_KEY in .env.local for live SMTP/API delivery)
--------------------------------------------------`
    );

    return {
      success: true,
      simulated: true,
      adminSent: true,
      userSent: true,
    };
  }

  try {
    const resend = new Resend(apiKey);

    const adminEmailPromise = resend.emails.send({
      from: fromEmail,
      to: [inboxEmail],
      replyTo: data.email, // Allows replying directly to the user
      subject: adminContent.subject,
      html: adminContent.html,
      text: adminContent.text,
    });

    const userEmailPromise = resend.emails.send({
      from: fromEmail,
      to: [data.email],
      subject: userContent.subject,
      html: userContent.html,
      text: userContent.text,
    });

    const [adminResult, userResult] = await Promise.allSettled([
      adminEmailPromise,
      userEmailPromise,
    ]);

    const adminSent =
      adminResult.status === "fulfilled" && !adminResult.value.error;
    const userSent =
      userResult.status === "fulfilled" && !userResult.value.error;

    if (!adminSent && adminResult.status === "fulfilled") {
      console.error(
        "[Support Email] Resend API error sending admin alert:",
        adminResult.value.error
      );
    } else if (adminResult.status === "rejected") {
      console.error(
        "[Support Email] Network rejection sending admin alert:",
        adminResult.reason
      );
    }

    if (!userSent && userResult.status === "fulfilled") {
      console.warn(
        "[Support Email] Resend error sending user confirmation:",
        userResult.value.error
      );
    }

    return {
      success: adminSent || userSent,
      adminSent,
      userSent,
      error: !adminSent ? "Admin notification could not be dispatched" : undefined,
    };
  } catch (err) {
    console.error("[Support Email] Unexpected error dispatching emails:", err);
    return {
      success: false,
      adminSent: false,
      userSent: false,
      error: err instanceof Error ? err.message : "Failed to dispatch email",
    };
  }
}
