"use client";

import React from "react";
import Link from "next/link";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { signout } from "@/app/auth/actions";
import {
  User,
  Settings,
  Palette,
  CreditCard,
  Shield,
  Bell,
  Link as LinkIcon,
  HelpCircle,
  LogOut,
  Tag
} from "lucide-react";
import { ThemeToggle } from "@/components/theme-toggle";
import { useNavUser } from "./nav-shell";

interface ProfileDropdownProps {
  user: any;
}

export function ProfileDropdown({ user }: ProfileDropdownProps) {
  const navUser = useNavUser();
  // Dashboard sub-pages pass raw JWT claims (without base64 DB avatars); prefer NavShell's enriched user.
  const effectiveUser = navUser
    ? {
        ...user,
        ...navUser,
        user_metadata: {
          ...user?.user_metadata,
          ...navUser.user_metadata,
          full_name: navUser.user_metadata?.full_name || user?.user_metadata?.full_name,
          avatar_url: navUser.user_metadata?.avatar_url || user?.user_metadata?.avatar_url,
        },
      }
    : user;

  const getInitials = (email?: string, name?: string) => {
    if (name) {
      return name.split(' ').map((n: string) => n[0]).join('').toUpperCase().slice(0, 2);
    }
    if (email) {
      return email[0].toUpperCase();
    }
    return 'U';
  };

  const displayName = effectiveUser?.user_metadata?.full_name || effectiveUser?.email?.split('@')[0] || 'User';
  const email = effectiveUser?.email || '';
  const avatarUrl = effectiveUser?.user_metadata?.avatar_url;

  return (
    <div className="flex items-center gap-2">
      {/* Standalone moon hidden on very narrow phones — the profile menu's
          "Appearance & Theme" entry covers it and tight headers need the room */}
      <div className="hidden sm:flex">
        <ThemeToggle />
      </div>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button
            type="button"
            data-touch-icon="true"
            className="rounded-full min-h-[44px] min-w-[44px] lg:min-h-0 lg:min-w-0 flex items-center justify-center outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 cursor-pointer shrink-0"
          >
            <span className="sr-only">Open profile menu for </span>
            <Avatar className="h-[32px] w-[32px] flex border border-border hover:border-primary/50 transition-colors">
              {avatarUrl && <AvatarImage src={avatarUrl} />}
              <AvatarFallback className="bg-primary/10 text-primary text-xs">
                {getInitials(email, displayName)}
              </AvatarFallback>
            </Avatar>
          </button>
        </DropdownMenuTrigger>
      <DropdownMenuContent className="w-56" align="end">
        <DropdownMenuGroup>
          <DropdownMenuLabel className="font-normal">
            <div className="flex flex-col space-y-1">
              <p className="text-sm font-medium leading-none">{displayName}</p>
              <p className="text-xs leading-none text-muted-foreground">
                {email}
              </p>
            </div>
          </DropdownMenuLabel>
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        
        <DropdownMenuGroup>
          <DropdownMenuItem render={<Link href="/profile" />}>
            <User className="mr-2 h-4 w-4" />
            <span>Profile</span>
          </DropdownMenuItem>
          <DropdownMenuItem render={<Link href="/settings" />}>
            <Settings className="mr-2 h-4 w-4" />
            <span>Settings</span>
          </DropdownMenuItem>
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        
        <DropdownMenuGroup>
          <DropdownMenuItem render={<Link href="/settings/appearance" />}>
            <Palette className="mr-2 h-4 w-4" />
            <span>Appearance & Theme</span>
          </DropdownMenuItem>
          <DropdownMenuItem render={<Link href="/settings/financial-preferences" />}>
            <CreditCard className="mr-2 h-4 w-4" />
            <span>Financial Preferences</span>
          </DropdownMenuItem>
          <DropdownMenuItem render={<Link href="/settings/categories" />}>
            <Tag className="mr-2 h-4 w-4" />
            <span>Categories</span>
          </DropdownMenuItem>
          <DropdownMenuItem render={<Link href="/settings/privacy-security" />}>
            <Shield className="mr-2 h-4 w-4" />
            <span>Privacy & Security</span>
          </DropdownMenuItem>
          <DropdownMenuItem render={<Link href="/settings/notifications" />}>
            <Bell className="mr-2 h-4 w-4" />
            <span>Notifications</span>
          </DropdownMenuItem>
          <DropdownMenuItem render={<Link href="/settings/connected-accounts" />}>
            <LinkIcon className="mr-2 h-4 w-4" />
            <span>Connected Accounts</span>
          </DropdownMenuItem>
        </DropdownMenuGroup>
        
        <DropdownMenuSeparator />
        
        <DropdownMenuItem render={<Link href="/help" />}>
          <HelpCircle className="mr-2 h-4 w-4" />
          <span>Help & Support</span>
        </DropdownMenuItem>
        
        <DropdownMenuSeparator />
        
        <DropdownMenuItem className="text-red-500 focus:text-red-500 focus:bg-red-500/10 cursor-pointer">
          <form action={signout} className="w-full">
            <button type="submit" className="w-full flex items-center">
              <LogOut className="mr-2 h-4 w-4" />
              <span>Sign Out</span>
            </button>
          </form>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  </div>
);
}
