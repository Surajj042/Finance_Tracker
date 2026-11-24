import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser, createClient } from "@/utils/supabase/server";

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
  subject: z.string().trim().min(4, "Subject must be at least 4 characters").max(150),
  description: z.string().trim().min(10, "Description must be at least 10 characters").max(2000),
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
    const rawBody = await req.json();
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
    const referenceId = generateReferenceId();

    // Check if user is authenticated to attach user_id
    let userId: string | null = null;
    try {
      const user = await getCurrentUser();
      if (user?.id) {
        userId = user.id;
      }
    } catch {
      // Unauthenticated or session lookup failed; proceed as guest inquiry
    }

    // Attempt insertion into Supabase support_tickets table if available
    try {
      const supabase = await createClient();
      await supabase.from("support_tickets").insert({
        reference_id: referenceId,
        user_id: userId,
        name: payload.name,
        email: payload.email,
        category: payload.category,
        subject: payload.subject,
        description: payload.description,
        diagnostics: payload.diagnostics || null,
        status: "open",
      });
    } catch (dbErr) {
      // If table doesn't exist yet or DB is unreachable in offline dev, log and continue safely
      console.warn("[Support API] Could not write to support_tickets table, logging ticket:", {
        referenceId,
        userId,
        category: payload.category,
        subject: payload.subject,
        error: dbErr instanceof Error ? dbErr.message : String(dbErr),
      });
    }

    // TODO: Wire Resend/SMTP email dispatcher here
    // Example:
    // await resend.emails.send({
    //   from: 'FinSpace Concierge <support@finspace.com>',
    //   to: [payload.email],
    //   subject: `[${referenceId}] We received your inquiry: ${payload.subject}`,
    //   react: SupportConfirmationEmail({ referenceId, name: payload.name }),
    // });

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
