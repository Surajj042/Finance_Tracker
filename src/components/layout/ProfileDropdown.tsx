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
  LayoutDashboard,
  Tag
} from "lucide-react";
import { useRouter } from "next/navigation";

interface ProfileDropdownProps {
  user: any;
}

export function ProfileDropdown({ user }: ProfileDropdownProps) {
  const router = useRouter();
  
  const getInitials = (email?: string, name?: string) => {
    if (name) {
      return name.split(' ').map((n: string) => n[0]).join('').toUpperCase().slice(0, 2);
    }
    if (email) {
      return email[0].toUpperCase();
    }
    return 'U';
  };

  const displayName = user?.user_metadata?.full_name || user?.email?.split('@')[0] || 'User';
  const email = user?.email || '';
  const avatarUrl = user?.user_metadata?.avatar_url;

  const handleSignOut = async () => {
    // The signout is a server action imported from auth actions. 
    // We can call it directly or wrap it in a form. Since it's a server action, calling it usually redirects, but if we need a form submission, we should use a form.
    // Let's create a hidden form and submit it, or just call the action.
    // However, it's safer to use the form approach as used in sidebar.
  };

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button className="rounded-full outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 ml-2">
          <Avatar className="h-8 w-8 hidden md:flex border border-border hover:border-primary/50 transition-colors">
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
            <span>Profile Overview</span>
          </DropdownMenuItem>
          <DropdownMenuItem render={<Link href="/profile/personal-information" />}>
            <Settings className="mr-2 h-4 w-4" />
            <span>Edit Profile</span>
          </DropdownMenuItem>
          <DropdownMenuItem render={<Link href="/profile/appearance" />}>
            <Palette className="mr-2 h-4 w-4" />
            <span>Personalization</span>
          </DropdownMenuItem>
          <DropdownMenuItem render={<Link href="/profile/financial-preferences" />}>
            <CreditCard className="mr-2 h-4 w-4" />
            <span>Financial Preferences</span>
          </DropdownMenuItem>
          <DropdownMenuItem render={<Link href="/profile/categories" />}>
            <Tag className="mr-2 h-4 w-4" />
            <span>Categories</span>
          </DropdownMenuItem>
        </DropdownMenuGroup>
        
        <DropdownMenuSeparator />
        
        <DropdownMenuGroup>
          <DropdownMenuItem render={<Link href="/profile/privacy-security" />}>
            <Shield className="mr-2 h-4 w-4" />
            <span>Privacy & Security</span>
          </DropdownMenuItem>
          <DropdownMenuItem render={<Link href="/profile/notifications" />}>
            <Bell className="mr-2 h-4 w-4" />
            <span>Notifications</span>
          </DropdownMenuItem>
          <DropdownMenuItem render={<Link href="/profile/connected-accounts" />}>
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
  );
}
