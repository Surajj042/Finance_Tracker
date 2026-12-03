import React from "react";
import { getCurrentUser } from "@/utils/supabase/server";
import { redirect } from "next/navigation";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { buttonVariants } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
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
  Link as LinkIcon,
} from "lucide-react";
import Link from "next/link";
import { apiGet, getDashboardData } from "@/lib/api/server";
import type { Profile } from "@/types/finance";

export default async function ProfileOverviewPage() {
  const user = await getCurrentUser();

  if (!user) {
    redirect("/login");
  }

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

  const accountsCount = dashboardData?.accounts?.length ?? 0;
  const transactionsCount = dashboardData?.transactions?.length ?? 0;
  const goalsCount = dashboardData?.goals?.length ?? 0;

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
      href: "/settings/financial-preferences",
    },
  ];

  const completedSteps = completionItems.filter((i) => i.done).length;
  const completionPercentage = Math.round((completedSteps / completionItems.length) * 100);

  return (
    <div className="space-y-6">
      {/* Page Header — matches Overview & Settings */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-foreground">
            Profile
          </h1>
          <p className="text-sm text-muted-foreground mt-1">
            Your identity, account activity, and workspace summary.
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <Link
            href="/profile/personal-information"
            className={buttonVariants({
              variant: "default",
              size: "sm",
              className: "gap-1.5",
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
              className: "gap-1.5",
            })}
          >
            <Settings size={14} />
            <span>Settings</span>
          </Link>
        </div>
      </div>

      {/* Identity Summary Card */}
      <Card className="border-border/80 bg-card shadow-2xs">
        <CardContent className="pt-6 flex flex-col sm:flex-row sm:items-center justify-between gap-5">
          <div className="flex items-center gap-4 min-w-0 w-full">
            <Link
              href="/profile/personal-information"
              className="relative group block rounded-full shrink-0 focus:outline-none focus:ring-2 focus:ring-primary focus:ring-offset-2"
              title="Update profile picture"
            >
              <Avatar className="size-16 sm:size-20 border border-border bg-muted">
                {avatarUrl && <AvatarImage src={avatarUrl} alt={displayName} />}
                <AvatarFallback className="bg-primary/10 text-primary text-xl font-semibold">
                  {getInitials(email, displayName)}
                </AvatarFallback>
              </Avatar>
              <div className="absolute inset-0 bg-black/55 rounded-full opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center text-white">
                <Camera size={18} />
              </div>
            </Link>

            <div className="min-w-0 flex-1 space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-xl font-semibold text-foreground truncate">{displayName}</h2>
                {user.email_confirmed_at && (
                  <Badge variant="secondary" className="text-xs font-medium gap-1 shrink-0">
                    <ShieldCheck className="size-3 text-primary" />
                    Verified
                  </Badge>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground min-w-0">
                <span className="inline-flex max-w-full min-w-0 items-center gap-1.5">
                  <Mail size={13} className="shrink-0" />
                  <span className="truncate">{email}</span>
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Calendar size={13} className="shrink-0" />
                  <span>Joined {createdAt}</span>
                </span>
                {dbProfile?.country && (
                  <span className="inline-flex items-center gap-1.5">
                    <MapPin size={13} className="shrink-0" />
                    <span>{dbProfile.country.toUpperCase()}</span>
                  </span>
                )}
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Activity Snapshot — matches Overview KPI cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <Link
          href="/dashboard/accounts"
          className="group rounded-xl border border-border/80 bg-card p-5 shadow-2xs hover:border-primary/40 transition-colors flex flex-col justify-between gap-4"
        >
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium text-muted-foreground">Accounts</span>
            <div className="size-8 rounded-lg bg-accent/70 text-muted-foreground flex items-center justify-center">
              <Wallet size={16} />
            </div>
          </div>
          <p className="text-2xl sm:text-3xl font-semibold tracking-tight text-foreground">
            {accountsCount}
          </p>
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span>Active wallets & banks</span>
            <span className="inline-flex items-center gap-0.5 group-hover:text-foreground transition-colors">
              Accounts <ChevronRight size={12} />
            </span>
          </div>
        </Link>

        <Link
          href="/dashboard/transactions"
          className="group rounded-xl border border-border/80 bg-card p-5 shadow-2xs hover:border-primary/40 transition-colors flex flex-col justify-between gap-4"
        >
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium text-muted-foreground">Transactions</span>
            <div className="size-8 rounded-lg bg-accent/70 text-muted-foreground flex items-center justify-center">
              <ArrowRightLeft size={16} />
            </div>
          </div>
          <p className="text-2xl sm:text-3xl font-semibold tracking-tight text-foreground">
            {transactionsCount}
          </p>
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span>Recent ledger records</span>
            <span className="inline-flex items-center gap-0.5 group-hover:text-foreground transition-colors">
              Transactions <ChevronRight size={12} />
            </span>
          </div>
        </Link>

        <Link
          href="/dashboard/goals"
          className="group rounded-xl border border-border/80 bg-card p-5 shadow-2xs hover:border-primary/40 transition-colors flex flex-col justify-between gap-4"
        >
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium text-muted-foreground">Savings Goals</span>
            <div className="size-8 rounded-lg bg-accent/70 text-muted-foreground flex items-center justify-center">
              <Target size={16} />
            </div>
          </div>
          <p className="text-2xl sm:text-3xl font-semibold tracking-tight text-foreground">
            {goalsCount}
          </p>
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span>Active savings targets</span>
            <span className="inline-flex items-center gap-0.5 group-hover:text-foreground transition-colors">
              Goals <ChevronRight size={12} />
            </span>
          </div>
        </Link>
      </div>

      {/* Main Content Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 space-y-6">
          {/* Personal Information */}
          <Card className="border-border/80 bg-card shadow-2xs">
            <CardHeader className="pb-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="min-w-0">
                <CardTitle className="text-base font-semibold">Personal Details</CardTitle>
                <CardDescription>
                  Your identity, contact, and localization information.
                </CardDescription>
              </div>
              <Link
                href="/profile/personal-information"
                className={buttonVariants({ variant: "ghost", size: "sm", className: "gap-1.5 text-xs self-start sm:self-auto shrink-0" })}
              >
                <Edit2 size={13} />
                <span>Edit</span>
              </Link>
            </CardHeader>
            <CardContent className="divide-y divide-border/60">
              <div className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-1">
                <span className="text-sm text-muted-foreground">Full Name</span>
                <span className="text-sm font-medium text-foreground">{displayName}</span>
              </div>
              <div className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-1">
                <span className="text-sm text-muted-foreground">Email Address</span>
                <span className="text-sm font-medium text-foreground break-all">{email}</span>
              </div>
              <div className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-1">
                <span className="text-sm text-muted-foreground">Phone Number</span>
                <span className="text-sm font-medium text-foreground">
                  {dbProfile?.phone || "Not provided"}
                </span>
              </div>
              <div className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-1">
                <span className="text-sm text-muted-foreground">Location & Timezone</span>
                <span className="text-sm font-medium text-foreground">
                  {dbProfile?.country?.toUpperCase() || "US"} • {dbProfile?.timezone || "UTC"}
                </span>
              </div>
              <div className="pt-3 flex flex-col sm:flex-row sm:items-start justify-between gap-2">
                <span className="text-sm text-muted-foreground shrink-0">Bio</span>
                {dbProfile?.bio ? (
                  <p className="text-sm text-foreground sm:text-right max-w-md">{dbProfile.bio}</p>
                ) : (
                  <Link
                    href="/profile/personal-information"
                    className="text-xs text-primary hover:underline font-medium inline-flex items-center gap-0.5"
                  >
                    <span>Add a short bio</span>
                    <ChevronRight size={12} />
                  </Link>
                )}
              </div>
            </CardContent>
          </Card>

          {/* Quick Settings Links */}
          <Card className="border-border/80 bg-card shadow-2xs">
            <CardHeader className="pb-3">
              <CardTitle className="text-base font-semibold">Workspace Shortcuts</CardTitle>
              <CardDescription>
                Jump directly to categories, appearance, bank connections, or backups.
              </CardDescription>
            </CardHeader>
            <CardContent className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Link
                href="/settings/categories"
                className="group p-3.5 rounded-xl border border-border/70 bg-background/60 hover:bg-accent/40 hover:border-border flex items-center justify-between transition-colors"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="size-8 rounded-lg bg-accent/70 text-muted-foreground flex items-center justify-center shrink-0">
                    <Tags size={15} />
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-foreground truncate">Categories</p>
                    <p className="text-xs text-muted-foreground truncate">Manage spending tags</p>
                  </div>
                </div>
                <ChevronRight size={15} className="text-muted-foreground group-hover:text-foreground shrink-0" />
              </Link>

              <Link
                href="/settings/appearance"
                className="group p-3.5 rounded-xl border border-border/70 bg-background/60 hover:bg-accent/40 hover:border-border flex items-center justify-between transition-colors"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="size-8 rounded-lg bg-accent/70 text-muted-foreground flex items-center justify-center shrink-0">
                    <Palette size={15} />
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-foreground truncate">Appearance</p>
                    <p className="text-xs text-muted-foreground truncate">Theme, accent & layout</p>
                  </div>
                </div>
                <ChevronRight size={15} className="text-muted-foreground group-hover:text-foreground shrink-0" />
              </Link>

              <Link
                href="/settings/connected-accounts"
                className="group p-3.5 rounded-xl border border-border/70 bg-background/60 hover:bg-accent/40 hover:border-border flex items-center justify-between transition-colors"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="size-8 rounded-lg bg-accent/70 text-muted-foreground flex items-center justify-center shrink-0">
                    <LinkIcon size={15} />
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-foreground truncate">Connected Accounts</p>
                    <p className="text-xs text-muted-foreground truncate">Bank feeds & sync</p>
                  </div>
                </div>
                <ChevronRight size={15} className="text-muted-foreground group-hover:text-foreground shrink-0" />
              </Link>

              <Link
                href="/settings/data-export"
                className="group p-3.5 rounded-xl border border-border/70 bg-background/60 hover:bg-accent/40 hover:border-border flex items-center justify-between transition-colors"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="size-8 rounded-lg bg-accent/70 text-muted-foreground flex items-center justify-center shrink-0">
                    <Download size={15} />
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-foreground truncate">Data & Export</p>
                    <p className="text-xs text-muted-foreground truncate">CSV & JSON archives</p>
                  </div>
                </div>
                <ChevronRight size={15} className="text-muted-foreground group-hover:text-foreground shrink-0" />
              </Link>
            </CardContent>
          </Card>
        </div>

        {/* Right Column: Account Summary & Setup */}
        <div className="space-y-6">
          <Card className="border-border/80 bg-card shadow-2xs">
            <CardHeader className="pb-3">
              <CardTitle className="text-base font-semibold">Account Summary</CardTitle>
              <CardDescription>Active defaults across your workspace.</CardDescription>
            </CardHeader>
            <CardContent className="divide-y divide-border/60 text-sm">
              <div className="py-2.5 flex justify-between items-center">
                <span className="text-muted-foreground">Login Method</span>
                <span className="font-medium text-foreground capitalize">
                  {user.app_metadata?.provider || "Email"}
                </span>
              </div>
              <div className="py-2.5 flex justify-between items-center">
                <span className="text-muted-foreground">Base Currency</span>
                <span className="font-medium text-foreground">{dbProfile?.currency || "NPR"}</span>
              </div>
              <div className="py-2.5 flex justify-between items-center">
                <span className="text-muted-foreground">Theme</span>
                <span className="font-medium text-foreground capitalize">
                  {dbProfile?.themePreference || "System"}
                </span>
              </div>
              <div className="pt-2.5 flex justify-between items-center">
                <span className="text-muted-foreground">Email Status</span>
                <span className="font-medium text-foreground">
                  {user.email_confirmed_at ? "Verified" : "Unverified"}
                </span>
              </div>
            </CardContent>
          </Card>

          <Card className="border-border/80 bg-card shadow-2xs">
            <CardHeader className="pb-3">
              <div className="flex items-center justify-between">
                <CardTitle className="text-base font-semibold">Profile Setup</CardTitle>
                <span className="text-xs font-semibold text-primary">{completionPercentage}%</span>
              </div>
              <CardDescription>
                {completionPercentage === 100
                  ? "Your profile is complete."
                  : "Finish the remaining details below."}
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <Progress value={completionPercentage} aria-label="Profile completion" className="h-1.5 rounded-full" />

              <div className="space-y-2">
                {completionItems.map((item, idx) => (
                  <div
                    key={idx}
                    className="flex items-center justify-between text-xs py-1"
                  >
                    <div className="flex items-center gap-2">
                      {item.done ? (
                        <CheckCircle2 size={14} className="text-emerald-500 shrink-0" />
                      ) : (
                        <div className="size-3.5 rounded-full border border-muted-foreground/50 shrink-0" />
                      )}
                      <span className={item.done ? "text-muted-foreground line-through" : "text-foreground font-medium"}>
                        {item.label}
                      </span>
                    </div>
                    {!item.done && item.href && (
                      <Link
                        href={item.href}
                        className="text-primary hover:underline font-medium inline-flex items-center gap-0.5"
                      >
                        <span>Complete</span>
                        <ChevronRight size={12} />
                      </Link>
                    )}
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
