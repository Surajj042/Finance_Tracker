import React from "react";
import { connection } from 'next/server';
import { createClient } from '@/utils/supabase/server';
import { redirect } from 'next/navigation';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button, buttonVariants } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { Badge } from "@/components/ui/badge";
import { ShieldCheck, Mail, Calendar, Edit2, Camera } from "lucide-react";
import Link from "next/link";
import { db } from "@/db";
import { profiles } from "@/db/schema";
import { eq } from "drizzle-orm";

export const instant = false;

export default async function ProfileOverviewPage() {
  await connection();
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  
  if (!user) {
    redirect('/login');
  }

  // Fetch from our DB for additional fields
  const dbProfile = await db.query.profiles.findFirst({
    where: eq(profiles.id, user.id)
  });

  const displayName = dbProfile?.fullName || user.user_metadata?.full_name || user.email?.split('@')[0] || 'User';
  const email = user.email || '';
  const avatarUrl = dbProfile?.avatarUrl || user.user_metadata?.avatar_url;
  const createdAt = dbProfile?.createdAt ? new Date(dbProfile.createdAt).toLocaleDateString('en-US', {
    year: 'numeric', month: 'long', day: 'numeric'
  }) : 'Unknown';

  const getInitials = (email?: string, name?: string) => {
    if (name) return name.split(' ').map((n: string) => n[0]).join('').toUpperCase().slice(0, 2);
    if (email) return email[0].toUpperCase();
    return 'U';
  };

  // Calculate profile completion
  let completionSteps = 0;
  const totalSteps = 4;
  if (user.user_metadata?.full_name) completionSteps++;
  if (user.email_confirmed_at) completionSteps++;
  if (avatarUrl) completionSteps++;
  if (dbProfile?.currency) completionSteps++;
  
  const completionPercentage = (completionSteps / totalSteps) * 100;

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row gap-6 items-start">
        <Card className="flex-1 bg-gradient-to-br from-card to-card/50 border-border/50 shadow-lg w-full">
          <CardContent className="p-8">
            <div className="flex flex-col sm:flex-row items-center sm:items-start gap-6">
              <div className="relative group">
                <Avatar className="h-28 w-28 border-4 border-background shadow-xl">
                  {avatarUrl && <AvatarImage src={avatarUrl} />}
                  <AvatarFallback className="bg-primary/10 text-primary text-3xl font-semibold">
                    {getInitials(email, displayName)}
                  </AvatarFallback>
                </Avatar>
                <div className="absolute inset-0 bg-black/60 rounded-full opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center cursor-pointer">
                  <Camera className="text-white w-8 h-8" />
                </div>
              </div>
              <div className="text-center sm:text-left flex-1 space-y-1 mt-2">
                <div className="flex items-center justify-center sm:justify-start gap-2">
                  <h2 className="text-2xl font-bold tracking-tight">{displayName}</h2>
                  {user.email_confirmed_at && (
                    <Badge variant="secondary" className="bg-primary/10 text-primary hover:bg-primary/20 transition-colors">
                      <ShieldCheck className="w-3 h-3 mr-1" />
                      Verified
                    </Badge>
                  )}
                </div>
                <p className="text-muted-foreground flex items-center justify-center sm:justify-start gap-1.5">
                  <Mail className="w-4 h-4" />
                  {email}
                </p>
                <p className="text-xs text-muted-foreground flex items-center justify-center sm:justify-start gap-1.5 pt-1">
                  <Calendar className="w-4 h-4" />
                  Joined {createdAt}
                </p>
              </div>
              <div className="flex flex-col gap-2 min-w-[140px] mt-4 sm:mt-0">
                <Link href="/profile/personal-information" className={buttonVariants({ variant: "default", className: "w-full" })}>
                  <Edit2 className="w-4 h-4 mr-2" />
                  Edit Profile
                </Link>
                <Link href="/profile/appearance" className={buttonVariants({ variant: "outline", className: "w-full" })}>
                  Personalize
                </Link>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <Card className="border-border/50 shadow-sm md:col-span-2">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <div>
              <CardTitle className="text-lg">Personal Information</CardTitle>
              <CardDescription>Your contact and identity details.</CardDescription>
            </div>
            <Link href="/profile/personal-information" className={buttonVariants({ variant: "ghost", size: "sm" })}>
              <Edit2 className="w-4 h-4" />
            </Link>
          </CardHeader>
          <CardContent className="space-y-4 pt-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1">
                <span className="text-sm text-muted-foreground">Full Name</span>
                <p className="font-medium">{displayName}</p>
              </div>
              <div className="space-y-1">
                <span className="text-sm text-muted-foreground">Email Address</span>
                <p className="font-medium">{email}</p>
              </div>
              <div className="space-y-1">
                <span className="text-sm text-muted-foreground">Phone Number</span>
                <p className="font-medium">{dbProfile?.phone || 'Not provided'}</p>
              </div>
              <div className="space-y-1">
                <span className="text-sm text-muted-foreground">Location</span>
                <p className="font-medium">{dbProfile?.country?.toUpperCase() || 'US'} • {dbProfile?.timezone || 'UTC'}</p>
              </div>
            </div>
            {dbProfile?.bio && (
              <div className="space-y-1 pt-2 border-t border-border/50">
                <span className="text-sm text-muted-foreground">Bio</span>
                <p className="text-sm">{dbProfile.bio}</p>
              </div>
            )}
          </CardContent>
        </Card>

        <div className="space-y-6 flex flex-col">
          <Card className="border-border/50 shadow-sm">
            <CardHeader>
              <CardTitle className="text-lg">Account Summary</CardTitle>
              <CardDescription>Your current subscription and limits</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="p-4 bg-muted/50 rounded-lg border border-border/50 flex justify-between items-center">
                <div>
                  <p className="font-semibold">Standard Plan</p>
                  <p className="text-xs text-muted-foreground">Free forever</p>
                </div>
                <Badge variant="outline">Current</Badge>
              </div>
              <div className="space-y-2 pt-2">
                <div className="flex justify-between text-sm">
                  <span className="text-muted-foreground">Login Provider</span>
                  <span className="font-medium capitalize">{user.app_metadata?.provider || 'Email'}</span>
                </div>
                <div className="flex justify-between text-sm">
                  <span className="text-muted-foreground">Default Currency</span>
                  <span className="font-medium">{dbProfile?.currency || 'USD'}</span>
                </div>
                <div className="flex justify-between text-sm">
                  <span className="text-muted-foreground">Theme Preference</span>
                  <span className="font-medium capitalize">{dbProfile?.themePreference || 'System'}</span>
                </div>
              </div>
            </CardContent>
          </Card>

          {completionPercentage < 100 && (
            <Card className="border-border/50 shadow-sm">
              <CardHeader>
                <CardTitle className="text-lg">Profile Setup</CardTitle>
                <CardDescription>Complete your profile</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="flex justify-between items-center text-sm mb-2">
                  <span className="font-medium text-muted-foreground">Completion</span>
                  <span className="font-bold text-primary">{completionPercentage}%</span>
                </div>
                <Progress value={completionPercentage} className="h-2" />
                <ul className="space-y-2 mt-4 text-sm">
                  <li className={`flex items-center gap-2 ${user.email_confirmed_at ? 'text-primary' : 'text-muted-foreground'}`}>
                    <div className={`w-2 h-2 rounded-full ${user.email_confirmed_at ? 'bg-primary' : 'bg-muted'}`} />
                    Verify email
                  </li>
                  <li className={`flex items-center gap-2 ${user.user_metadata?.full_name ? 'text-primary' : 'text-muted-foreground'}`}>
                    <div className={`w-2 h-2 rounded-full ${user.user_metadata?.full_name ? 'bg-primary' : 'bg-muted'}`} />
                    Add full name
                  </li>
                  <li className={`flex items-center gap-2 ${avatarUrl ? 'text-primary' : 'text-muted-foreground'}`}>
                    <div className={`w-2 h-2 rounded-full ${avatarUrl ? 'bg-primary' : 'bg-muted'}`} />
                    Upload picture
                  </li>
                </ul>
              </CardContent>
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}
