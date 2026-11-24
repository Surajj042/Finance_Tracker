import React from "react";
import { getCurrentUser } from "@/utils/supabase/server";
import { redirect } from "next/navigation";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { buttonVariants } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { Badge } from "@/components/ui/badge";
import {
  ShieldCheck,
  Mail,
  Calendar,
  Edit2,
  Camera,
  Wallet,
  ArrowRightLeft,
  Target,
  Settings,
  Palette,
  Tags,
  Download,
  MapPin,
  CheckCircle2,
  ChevronRight,
  User as UserIcon,
  Phone,
  Sparkles,
  Link as LinkIcon,
  Check,
} from "lucide-react";
import Link from "next/link";
import { apiGet, getDashboardData } from "@/lib/api/server";
import type { Profile } from "@/types/finance";

export default async function ProfileOverviewPage() {
  const user = await getCurrentUser();

  if (!user) {
    redirect("/login");
  }

  // Fetch profile and cached dashboard data in parallel
  const [dbProfile, dashboardData] = await Promise.all([
    apiGet<Profile | null>("/profile").catch(() => null),
    getDashboardData().catch(() => null),
  ]);

  const displayName =
    dbProfile?.fullName ||
    user.user_metadata?.full_name ||
    user.email?.split("@")[0] ||
    "User";
  const email = user.email || "";
  const avatarUrl = dbProfile?.avatarUrl || user.user_metadata?.avatar_url;
  const createdAt = dbProfile?.createdAt
    ? new Date(dbProfile.createdAt).toLocaleDateString("en-US", {
        year: "numeric",
        month: "long",
        day: "numeric",
      })
    : "Recently";

  const getInitials = (userEmail?: string, name?: string) => {
    if (name) {
      return name
        .split(" ")
        .map((n: string) => n[0])
        .join("")
        .toUpperCase()
        .slice(0, 2);
    }
    if (userEmail) return userEmail[0].toUpperCase();
    return "U";
  };

  // Metrics
  const accountsCount = dashboardData?.accounts?.length ?? 0;
  const transactionsCount = dashboardData?.transactions?.length ?? 0;
  const goalsCount = dashboardData?.goals?.length ?? 0;

  // Profile completion calculation
  const completionItems = [
    { label: "Verify email address", done: Boolean(user.email_confirmed_at), href: null },
    {
      label: "Add full name",
      done: Boolean(dbProfile?.fullName || user.user_metadata?.full_name),
      href: "/profile/personal-information",
    },
    {
      label: "Upload profile picture",
      done: Boolean(avatarUrl),
      href: "/profile/personal-information",
    },
    {
      label: "Add phone number",
      done: Boolean(dbProfile?.phone),
      href: "/profile/personal-information",
    },
    {
      label: "Set default currency",
      done: Boolean(dbProfile?.currency),
      href: "/profile/financial-preferences",
    },
  ];

  const completedSteps = completionItems.filter((i) => i.done).length;
  const completionPercentage = Math.round((completedSteps / completionItems.length) * 100);

  return (
    <div className="w-full space-y-6">
      {/* Profile Hero Section with Cover Banner */}
      <div className="relative overflow-hidden rounded-2xl border border-border/80 bg-card/40 backdrop-blur-md shadow-sm">
        {/* Cover Banner with Ambient Mesh Glow */}
        <div className="h-28 sm:h-36 w-full relative overflow-hidden bg-gradient-to-r from-blue-700/25 via-indigo-600/20 to-violet-700/25 border-b border-border/40">
          <div className="absolute -top-12 -right-12 size-48 rounded-full bg-primary/20 blur-2xl pointer-events-none" />
          <div className="absolute -bottom-8 left-1/3 size-36 rounded-full bg-indigo-500/15 blur-xl pointer-events-none" />
          <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-primary/10 via-transparent to-transparent pointer-events-none" />

          {/* Banner Tag */}
          <div className="absolute top-4 right-4 sm:top-5 sm:right-6">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-medium bg-background/70 text-foreground/90 backdrop-blur-md border border-border/60 shadow-xs">
              <Sparkles size={12} className="text-primary" />
              FinSpace Account
            </span>
          </div>
        </div>

        {/* Hero Content Area */}
        <div className="px-6 sm:px-8 pb-6 sm:pb-8 pt-0">
          <div className="flex flex-col sm:flex-row items-center sm:items-end justify-between gap-6 -mt-12 sm:-mt-14">
            {/* Avatar & Core Identity */}
            <div className="flex flex-col sm:flex-row items-center sm:items-end gap-5 text-center sm:text-left">
              <Link
                href="/profile/personal-information"
                className="relative group block rounded-full shrink-0 focus:outline-none focus:ring-2 focus:ring-primary focus:ring-offset-2"
                title="Update profile picture"
              >
                <Avatar className="size-24 sm:size-28 ring-4 ring-background border-2 border-border/80 shadow-xl bg-card">
                  {avatarUrl && <AvatarImage src={avatarUrl} alt={displayName} />}
                  <AvatarFallback className="bg-primary/10 text-primary text-3xl font-semibold">
                    {getInitials(email, displayName)}
                  </AvatarFallback>
                </Avatar>

                {/* Status Dot */}
                <span
                  className="absolute bottom-1 right-1 size-4 rounded-full bg-emerald-500 ring-2 ring-background flex items-center justify-center shadow-xs"
                  title="Active Account"
                >
                  <span className="size-1.5 rounded-full bg-white" />
                </span>

                {/* Hover Camera Overlay */}
                <div className="absolute inset-0 bg-black/60 rounded-full opacity-0 group-hover:opacity-100 transition-opacity flex flex-col items-center justify-center cursor-pointer text-white">
                  <Camera size={22} />
                  <span className="text-[10px] font-medium mt-0.5">Edit</span>
                </div>
              </Link>

              {/* Identity Details */}
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2.5">
                  <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-foreground">
                    {displayName}
                  </h1>
                  {user.email_confirmed_at && (
                    <Badge
                      variant="secondary"
                      className="bg-primary/10 text-primary hover:bg-primary/15 transition-colors text-xs font-medium"
                    >
                      <ShieldCheck className="size-3 mr-1" />
                      Verified
                    </Badge>
                  )}
                </div>

                <div className="flex flex-wrap items-center justify-center sm:justify-start gap-3 sm:gap-4 text-xs text-muted-foreground">
                  <span className="flex items-center gap-1.5">
                    <Mail size={13} className="shrink-0 text-muted-foreground/80" />
                    <span>{email}</span>
                  </span>
                  <span className="flex items-center gap-1.5">
                    <Calendar size={13} className="shrink-0 text-muted-foreground/80" />
                    <span>Joined {createdAt}</span>
                  </span>
                  {dbProfile?.country && (
                    <span className="flex items-center gap-1.5">
                      <MapPin size={13} className="shrink-0 text-muted-foreground/80" />
                      <span>{dbProfile.country.toUpperCase()}</span>
                    </span>
                  )}
                </div>
              </div>
            </div>

            {/* Action Buttons */}
            <div className="flex items-center gap-2.5 shrink-0 w-full sm:w-auto justify-center sm:justify-end">
              <Link
                href="/profile/personal-information"
                className={buttonVariants({
                  variant: "default",
                  size: "sm",
                  className: "gap-2 shadow-xs cursor-pointer",
                })}
              >
                <Edit2 size={14} />
                <span>Edit Profile</span>
              </Link>

              <Link
                href="/settings"
                className={buttonVariants({
                  variant: "outline",
                  size: "sm",
                  className: "gap-1.5 cursor-pointer text-muted-foreground hover:text-foreground",
                })}
              >
                <Settings size={14} />
                <span className="hidden sm:inline">Settings</span>
              </Link>
            </div>
          </div>
        </div>
      </div>

      {/* Financial Snapshot Strip */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4 w-full">
        <Link
          href="/dashboard/accounts"
          className="group rounded-xl border border-border/70 bg-card/40 hover:bg-card/70 hover:border-primary/40 p-4 backdrop-blur-sm transition-all duration-200"
        >
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs text-muted-foreground font-medium">Accounts</span>
            <div className="size-7 rounded-lg bg-blue-500/10 text-blue-500 flex items-center justify-center group-hover:scale-105 transition-transform">
              <Wallet size={15} />
            </div>
          </div>
          <p className="text-xl font-bold text-foreground">{accountsCount}</p>
          <p className="text-[11px] text-muted-foreground mt-0.5">Active wallets & banks</p>
        </Link>

        <Link
          href="/dashboard/transactions"
          className="group rounded-xl border border-border/70 bg-card/40 hover:bg-card/70 hover:border-primary/40 p-4 backdrop-blur-sm transition-all duration-200"
        >
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs text-muted-foreground font-medium">Ledger Activity</span>
            <div className="size-7 rounded-lg bg-emerald-500/10 text-emerald-500 flex items-center justify-center group-hover:scale-105 transition-transform">
              <ArrowRightLeft size={15} />
            </div>
          </div>
          <p className="text-xl font-bold text-foreground">{transactionsCount}</p>
          <p className="text-[11px] text-muted-foreground mt-0.5">Logged records</p>
        </Link>

        <Link
          href="/dashboard/goals"
          className="group rounded-xl border border-border/70 bg-card/40 hover:bg-card/70 hover:border-primary/40 p-4 backdrop-blur-sm transition-all duration-200"
        >
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs text-muted-foreground font-medium">Savings Goals</span>
            <div className="size-7 rounded-lg bg-violet-500/10 text-violet-500 flex items-center justify-center group-hover:scale-105 transition-transform">
              <Target size={15} />
            </div>
          </div>
          <p className="text-xl font-bold text-foreground">{goalsCount}</p>
          <p className="text-[11px] text-muted-foreground mt-0.5">Active targets</p>
        </Link>

        <div className="rounded-xl border border-border/70 bg-card/40 p-4 backdrop-blur-sm">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs text-muted-foreground font-medium">Security</span>
            <div className="size-7 rounded-lg bg-amber-500/10 text-amber-500 flex items-center justify-center">
              <ShieldCheck size={15} />
            </div>
          </div>
          <p className="text-xl font-bold text-foreground">Protected</p>
          <p className="text-[11px] text-muted-foreground mt-0.5">End-to-end encrypted</p>
        </div>
      </div>

      {/* Main Two-Column Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 w-full">
        {/* Left 2 Columns: Personal Info & Quick Navigation Hub */}
        <div className="lg:col-span-2 space-y-6">
          {/* Personal Information */}
          <div className="rounded-2xl border border-border/80 bg-card/40 p-6 backdrop-blur-sm shadow-sm space-y-6">
            <div className="flex items-center justify-between pb-4 border-b border-border/60">
              <div>
                <h2 className="text-base font-semibold text-foreground">Personal Information</h2>
                <p className="text-xs text-muted-foreground mt-0.5">
                  Your identity, contact and localization details.
                </p>
              </div>
              <Link
                href="/profile/personal-information"
                className={buttonVariants({
                  variant: "ghost",
                  size: "sm",
                  className: "size-8 p-0 cursor-pointer",
                })}
                title="Edit Personal Information"
              >
                <Edit2 size={14} className="text-muted-foreground hover:text-foreground" />
              </Link>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
              <div className="p-3.5 rounded-xl bg-background/50 border border-border/50 flex items-start gap-3">
                <div className="size-8 rounded-lg bg-primary/10 text-primary flex items-center justify-center shrink-0 mt-0.5">
                  <UserIcon size={16} />
                </div>
                <div className="min-w-0">
                  <span className="text-[11px] uppercase tracking-wider text-muted-foreground font-medium block">
                    Full Name
                  </span>
                  <p className="text-sm font-semibold text-foreground truncate mt-0.5">
                    {displayName}
                  </p>
                </div>
              </div>

              <div className="p-3.5 rounded-xl bg-background/50 border border-border/50 flex items-start gap-3">
                <div className="size-8 rounded-lg bg-primary/10 text-primary flex items-center justify-center shrink-0 mt-0.5">
                  <Mail size={16} />
                </div>
                <div className="min-w-0">
                  <span className="text-[11px] uppercase tracking-wider text-muted-foreground font-medium block">
                    Email Address
                  </span>
                  <p className="text-sm font-semibold text-foreground truncate mt-0.5">{email}</p>
                </div>
              </div>

              <div className="p-3.5 rounded-xl bg-background/50 border border-border/50 flex items-start gap-3">
                <div className="size-8 rounded-lg bg-primary/10 text-primary flex items-center justify-center shrink-0 mt-0.5">
                  <Phone size={16} />
                </div>
                <div className="min-w-0">
                  <span className="text-[11px] uppercase tracking-wider text-muted-foreground font-medium block">
                    Phone Number
                  </span>
                  <p className="text-sm font-semibold text-foreground truncate mt-0.5">
                    {dbProfile?.phone || "Not provided"}
                  </p>
                </div>
              </div>

              <div className="p-3.5 rounded-xl bg-background/50 border border-border/50 flex items-start gap-3">
                <div className="size-8 rounded-lg bg-primary/10 text-primary flex items-center justify-center shrink-0 mt-0.5">
                  <MapPin size={16} />
                </div>
                <div className="min-w-0">
                  <span className="text-[11px] uppercase tracking-wider text-muted-foreground font-medium block">
                    Location & Timezone
                  </span>
                  <p className="text-sm font-semibold text-foreground truncate mt-0.5">
                    {dbProfile?.country?.toUpperCase() || "US"} • {dbProfile?.timezone || "UTC"}
                  </p>
                </div>
              </div>
            </div>

            {/* Bio Card */}
            <div className="pt-2">
              <span className="text-[11px] uppercase tracking-wider text-muted-foreground font-medium block mb-2">
                Biography
              </span>
              {dbProfile?.bio ? (
                <div className="p-4 rounded-xl bg-background/50 border-l-4 border-l-primary border border-border/50 text-sm text-foreground/90 leading-relaxed italic">
                  &ldquo;{dbProfile.bio}&rdquo;
                </div>
              ) : (
                <div className="p-4 rounded-xl bg-background/30 border border-dashed border-border text-center">
                  <p className="text-xs text-muted-foreground">No bio provided yet.</p>
                  <Link
                    href="/profile/personal-information"
                    className="text-xs text-primary hover:underline font-medium inline-flex items-center gap-1 mt-1"
                  >
                    <span>Add a short bio</span>
                    <ChevronRight size={12} />
                  </Link>
                </div>
              )}
            </div>
          </div>

          {/* Connected Management Hub (Actionable Shortcuts) */}
          <div className="rounded-2xl border border-border/80 bg-card/40 p-6 backdrop-blur-sm shadow-sm space-y-4">
            <div className="pb-3 border-b border-border/60">
              <h2 className="text-base font-semibold text-foreground">Preferences & Management</h2>
              <p className="text-xs text-muted-foreground mt-0.5">
                Quick access to customize your accounts, categories, and appearance.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <Link
                href="/profile/categories"
                className="group p-3.5 rounded-xl border border-border/60 bg-background/50 hover:bg-card/70 hover:border-primary/40 flex items-center justify-between transition-all"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="size-9 rounded-lg bg-orange-500/10 text-orange-500 flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform">
                    <Tags size={16} />
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-foreground truncate">
                      Expense Categories
                    </p>
                    <p className="text-[11px] text-muted-foreground truncate">
                      Manage budget & tags
                    </p>
                  </div>
                </div>
                <ChevronRight size={15} className="text-muted-foreground/60 group-hover:text-foreground group-hover:translate-x-0.5 transition-all shrink-0" />
              </Link>

              <Link
                href="/profile/appearance"
                className="group p-3.5 rounded-xl border border-border/60 bg-background/50 hover:bg-card/70 hover:border-primary/40 flex items-center justify-between transition-all"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="size-9 rounded-lg bg-violet-500/10 text-violet-500 flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform">
                    <Palette size={16} />
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-foreground truncate">
                      Appearance & Theme
                    </p>
                    <p className="text-[11px] text-muted-foreground truncate">
                      Dark, Light & accents
                    </p>
                  </div>
                </div>
                <ChevronRight size={15} className="text-muted-foreground/60 group-hover:text-foreground group-hover:translate-x-0.5 transition-all shrink-0" />
              </Link>

              <Link
                href="/profile/connected-accounts"
                className="group p-3.5 rounded-xl border border-border/60 bg-background/50 hover:bg-card/70 hover:border-primary/40 flex items-center justify-between transition-all"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="size-9 rounded-lg bg-blue-500/10 text-blue-500 flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform">
                    <LinkIcon size={16} />
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-foreground truncate">
                      Connected Accounts
                    </p>
                    <p className="text-[11px] text-muted-foreground truncate">
                      Bank feeds & institutions
                    </p>
                  </div>
                </div>
                <ChevronRight size={15} className="text-muted-foreground/60 group-hover:text-foreground group-hover:translate-x-0.5 transition-all shrink-0" />
              </Link>

              <Link
                href="/profile/data-export"
                className="group p-3.5 rounded-xl border border-border/60 bg-background/50 hover:bg-card/70 hover:border-primary/40 flex items-center justify-between transition-all"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="size-9 rounded-lg bg-emerald-500/10 text-emerald-500 flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform">
                    <Download size={16} />
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-foreground truncate">
                      Data Portability
                    </p>
                    <p className="text-[11px] text-muted-foreground truncate">
                      CSV & JSON archives
                    </p>
                  </div>
                </div>
                <ChevronRight size={15} className="text-muted-foreground/60 group-hover:text-foreground group-hover:translate-x-0.5 transition-all shrink-0" />
              </Link>
            </div>
          </div>
        </div>

        {/* Right 1 Column: Plan Summary & Profile Setup */}
        <div className="space-y-6">
          {/* Plan & Tier Summary */}
          <div className="rounded-2xl border border-border/80 bg-card/40 p-6 backdrop-blur-sm shadow-sm space-y-4">
            <div className="pb-3 border-b border-border/60 flex items-center justify-between">
              <div>
                <h2 className="text-base font-semibold text-foreground">Membership & Tier</h2>
                <p className="text-xs text-muted-foreground mt-0.5">Your platform subscription</p>
              </div>
              <Badge variant="outline" className="border-primary/40 bg-primary/10 text-primary text-xs">
                Active
              </Badge>
            </div>

            <div className="p-4 rounded-xl bg-gradient-to-br from-primary/10 via-primary/5 to-transparent border border-primary/20">
              <div className="flex items-center justify-between mb-2">
                <span className="font-bold text-sm text-foreground">Standard Plan</span>
                <span className="text-[11px] font-semibold text-primary">Free Forever</span>
              </div>
              <p className="text-xs text-muted-foreground leading-relaxed">
                Full access to financial analytics, deterministic ledger SQL, and receipt parsing.
              </p>

              <div className="mt-3.5 pt-3 border-t border-border/50 space-y-2 text-xs">
                <div className="flex items-center gap-2 text-foreground/90">
                  <Check size={13} className="text-emerald-500 shrink-0" />
                  <span>Unlimited ledger transactions</span>
                </div>
                <div className="flex items-center gap-2 text-foreground/90">
                  <Check size={13} className="text-emerald-500 shrink-0" />
                  <span>AI financial assistant</span>
                </div>
                <div className="flex items-center gap-2 text-foreground/90">
                  <Check size={13} className="text-emerald-500 shrink-0" />
                  <span>Multi-account reconciliation</span>
                </div>
              </div>
            </div>

            <div className="space-y-2.5 pt-1 text-xs">
              <div className="flex justify-between items-center py-1 border-b border-border/40">
                <span className="text-muted-foreground">Login Method</span>
                <span className="font-medium text-foreground capitalize">
                  {user.app_metadata?.provider || "Email"}
                </span>
              </div>
              <div className="flex justify-between items-center py-1 border-b border-border/40">
                <span className="text-muted-foreground">Default Currency</span>
                <span className="font-semibold text-primary">
                  {dbProfile?.currency || "USD"}
                </span>
              </div>
              <div className="flex justify-between items-center py-1">
                <span className="text-muted-foreground">Theme Preference</span>
                <span className="font-medium text-foreground capitalize">
                  {dbProfile?.themePreference || "Dark"}
                </span>
              </div>
            </div>
          </div>

          {/* Profile Completion Checklist */}
          <div className="rounded-2xl border border-border/80 bg-card/40 p-6 backdrop-blur-sm shadow-sm space-y-4">
            <div className="pb-3 border-b border-border/60">
              <div className="flex items-center justify-between mb-1">
                <h2 className="text-base font-semibold text-foreground">Profile Setup</h2>
                <span className="text-xs font-bold text-primary">{completionPercentage}%</span>
              </div>
              <p className="text-xs text-muted-foreground">
                {completionPercentage === 100
                  ? "All set! Your profile is 100% complete."
                  : "Complete these steps to unlock full customization."}
              </p>
            </div>

            <div>
              <Progress value={completionPercentage} className="h-2 rounded-full" />
            </div>

            <div className="space-y-2.5 pt-1">
              {completionItems.map((item, idx) => (
                <div
                  key={idx}
                  className={`flex items-center justify-between text-xs p-2 rounded-lg transition-colors ${
                    item.done
                      ? "text-muted-foreground bg-background/20"
                      : "text-foreground bg-primary/5 hover:bg-primary/10"
                  }`}
                >
                  <div className="flex items-center gap-2.5">
                    {item.done ? (
                      <CheckCircle2 size={15} className="text-emerald-500 shrink-0" />
                    ) : (
                      <div className="size-3.5 rounded-full border-2 border-primary/50 shrink-0" />
                    )}
                    <span className={item.done ? "line-through opacity-80" : "font-medium"}>
                      {item.label}
                    </span>
                  </div>

                  {!item.done && item.href && (
                    <Link
                      href={item.href}
                      className="text-[11px] text-primary hover:underline font-semibold flex items-center gap-0.5"
                    >
                      <span>Complete</span>
                      <ChevronRight size={12} />
                    </Link>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
