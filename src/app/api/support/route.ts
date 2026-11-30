import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser, createClient } from "@/utils/supabase/server";
import { createAdminClient } from "@/utils/supabase/admin";
import {
  extractClientIp,
  checkSupportRateLimit,
  recordSupportHit,
} from "@/lib/email/rate-limiter";
import { sanitizeHeader } from "@/lib/email/templates/html-utils";
import { sendSupportEmails } from "@/lib/email/send-support-email";

// Request payload schema
const supportTicketSchema = z.object({
  name: z.string().trim().min(2, "Name must be at least 2 characters").max(100),
  email: z.string().trim().email("Please provide a valid email address"),
  category: z.enum([
    "bug",
    "account",
    "transactions",
    "feature",
    "privacy",
    "other",
  ]),
  subject: z.string().trim().min(3, "Subject must be at least 3 characters").max(150),
  description: z.string().trim().min(10, "Description must be at least 10 characters").max(3000),
  website: z.string().optional(), // Honeypot trap field
  _mountedAt: z.number().optional(), // Bot submission speed check
  diagnostics: z
    .object({
      appVersion: z.string().optional(),
      userAgent: z.string().optional(),
      screenResolution: z.string().optional(),
      timestamp: z.string().optional(),
      theme: z.string().optional(),
      locale: z.string().optional(),
    })
    .optional(),
});

function generateReferenceId(): string {
  // Generates reference format e.g. FS-8492
  const randomDigits = Math.floor(1000 + Math.random() * 9000);
  return `FS-${randomDigits}`;
}

export async function POST(req: NextRequest) {
  try {
    const rawBody = await req.json().catch(() => null);
    if (!rawBody || typeof rawBody !== "object") {
      return NextResponse.json({ error: "Invalid JSON payload" }, { status: 400 });
    }

    // 1. Silent Honeypot Trap
    // If the hidden 'website' field is populated, a bot filled it. Silently return 200 OK.
    if (
      typeof rawBody.website === "string" &&
      rawBody.website.trim().length > 0
    ) {
      return NextResponse.json({
        success: true,
        referenceId: generateReferenceId(),
        message: "Support request received successfully. Our team will review it shortly.",
      });
    }

    // 2. Submission Speed Check (< 2 seconds is likely an automated bot)
    if (typeof rawBody._mountedAt === "number") {
      const elapsedMs = Date.now() - rawBody._mountedAt;
      if (elapsedMs < 2000) {
        return NextResponse.json(
          {
            error: "Submission too fast. Please take a moment to review your message before submitting.",
          },
          { status: 400 }
        );
      }
    }

    // 3. Schema Validation
    const parseResult = supportTicketSchema.safeParse(rawBody);
    if (!parseResult.success) {
      return NextResponse.json(
        {
          error: "Validation failed",
          details: parseResult.error.flatten().fieldErrors,
        },
        { status: 400 }
      );
    }

    const payload = parseResult.data;
    const clientIp = extractClientIp(req.headers);

    // 4. Rate Limiting Check (IP & Email sliding window + DB checks)
    const rateLimit = await checkSupportRateLimit(clientIp, payload.email);
    if (!rateLimit.allowed) {
      return NextResponse.json(
        {
          error: rateLimit.error || "Too many requests. Please try again later.",
          retryAfterSeconds: rateLimit.retryAfterSeconds,
        },
        {
          status: 429,
          headers: {
            "Retry-After": String(rateLimit.retryAfterSeconds || 60),
          },
        }
      );
    }

    // Record rate limit hit
    recordSupportHit(clientIp, payload.email);

    // 5. Header Sanitization (CRLF email injection prevention)
    const sanitizedName = sanitizeHeader(payload.name);
    const sanitizedEmail = sanitizeHeader(payload.email);
    const sanitizedSubject = sanitizeHeader(payload.subject);

    const referenceId = generateReferenceId();

    // 6. Optional Session Association
    let userId: string | null = null;
    try {
      const user = await getCurrentUser();
      if (user?.id) {
        userId = user.id;
      }
    } catch {
      // Unauthenticated visitor; proceed as guest
    }

    // 7. Persist to Database (Supabase / Postgres)
    try {
      const supabase = process.env.SUPABASE_SERVICE_ROLE_KEY
        ? createAdminClient()
        : await createClient();
      const { error: insertError } = await supabase.from("support_tickets").insert({
        reference_id: referenceId,
        user_id: userId,
        client_ip: clientIp,
        name: sanitizedName,
        email: sanitizedEmail,
        category: payload.category,
        subject: sanitizedSubject,
        description: payload.description,
        diagnostics: payload.diagnostics || null,
        status: "open",
      });
      if (insertError) {
        console.warn("[Support API] Failed to insert support_tickets row:", {
          referenceId,
          userId,
          clientIp,
          category: payload.category,
          subject: sanitizedSubject,
          error: insertError.message,
        });
      }
    } catch (dbErr) {
      console.warn("[Support API] Could not write to support_tickets table, logging ticket:", {
        referenceId,
        userId,
        clientIp,
        category: payload.category,
        subject: sanitizedSubject,
        error: dbErr instanceof Error ? dbErr.message : String(dbErr),
      });
    }

    // 8. Email Dispatch (Admin Notification + User Confirmation via Resend)
    await sendSupportEmails({
      referenceId,
      name: sanitizedName,
      email: sanitizedEmail,
      category: payload.category,
      subject: sanitizedSubject,
      description: payload.description,
      diagnostics: payload.diagnostics,
      submittedAt: new Date().toUTCString(),
    });

    return NextResponse.json({
      success: true,
      referenceId,
      message: "Support request received successfully. Our team will review it shortly.",
    });
  } catch (err) {
    console.error("[Support API] Unexpected error processing support ticket:", err);
    return NextResponse.json(
      { error: "Internal server error. Please try again or email support@finspace.com directly." },
      { status: 500 }
    );
  }
}
