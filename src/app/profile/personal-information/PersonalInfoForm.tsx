"use client";

import React, { useState, useRef } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { updatePersonalInfo } from "../actions";
import { toast } from "sonner";

export function PersonalInfoForm({ 
  initialData 
}: { 
  initialData: {
    fullName: string;
    email: string;
    phone: string;
    country: string;
    bio: string;
    avatarUrl: string;
  } 
}) {
  const [isLoading, setIsLoading] = useState(false);
  const [avatarUrl, setAvatarUrl] = useState(initialData.avatarUrl || "");
  const [isUploadingAvatar, setIsUploadingAvatar] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const getInitials = (email?: string, name?: string) => {
    if (name) return name.split(' ').map((n: string) => n[0]).join('').toUpperCase().slice(0, 2);
    if (email) return email[0].toUpperCase();
    return 'U';
  };

  const handleAvatarFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > 2 * 1024 * 1024) {
      toast.error("Image file size must be less than 2MB");
      return;
    }

    try {
      setIsUploadingAvatar(true);
      const base64Url = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = (readerEvent) => resolve(readerEvent.target?.result as string);
        reader.onerror = () => reject(new Error("Failed to read image file"));
        reader.readAsDataURL(file);
      });
      setAvatarUrl(base64Url);

      // Instantly save to profile
      const fd = new FormData();
      fd.set("avatarUrl", base64Url);
      await updatePersonalInfo(fd);
      toast.success("Profile picture updated");
    } catch {
      toast.error("Failed to upload image");
    } finally {
      setIsUploadingAvatar(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const handleRemoveAvatar = async () => {
    try {
      setIsUploadingAvatar(true);
      setAvatarUrl("");
      const fd = new FormData();
      fd.set("avatarUrl", "");
      await updatePersonalInfo(fd);
      toast.success("Profile picture removed");
    } catch {
      toast.error("Failed to remove profile picture");
    } finally {
      setIsUploadingAvatar(false);
    }
  };

  async function onSubmit(formData: FormData) {
    try {
      setIsLoading(true);
      if (avatarUrl) {
        formData.set("avatarUrl", avatarUrl);
      }
      await updatePersonalInfo(formData);
      toast.success("Profile updated successfully");
    } catch {
      toast.error("Failed to update profile");
    } finally {
      setIsLoading(false);
    }
  }

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle>Profile Picture</CardTitle>
          <CardDescription>This is how others will see you on the platform.</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="flex items-center gap-6">
            <Avatar className="h-24 w-24 border border-border">
              {avatarUrl && <AvatarImage src={avatarUrl} />}
              <AvatarFallback className="bg-primary/10 text-primary text-2xl font-medium">
                {getInitials(initialData.email, initialData.fullName)}
              </AvatarFallback>
            </Avatar>
            <div className="space-y-3">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={handleAvatarFileChange}
              />
              <div className="flex gap-3">
                <Button 
                  size="sm" 
                  type="button" 
                  disabled={isUploadingAvatar}
                  onClick={() => fileInputRef.current?.click()}
                >
                  {isUploadingAvatar ? "Processing..." : "Upload new picture"}
                </Button>
                <Button 
                  size="sm" 
                  variant="outline" 
                  type="button"
                  disabled={!avatarUrl || isUploadingAvatar}
                  onClick={handleRemoveAvatar}
                >
                  Remove
                </Button>
              </div>
              <p className="text-xs text-muted-foreground">
                At least 256x256px. Max 2MB.
              </p>
            </div>
          </div>
        </CardContent>
      </Card>

      <form action={onSubmit}>
        <input type="hidden" name="avatarUrl" value={avatarUrl} />
        <Card>
          <CardHeader>
            <CardTitle>Personal Details</CardTitle>
            <CardDescription>Update your name and contact information.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="space-y-2">
                <label className="text-sm font-medium">Full Name</label>
                <Input name="fullName" defaultValue={initialData.fullName || ""} placeholder="John Doe" required />
              </div>
              <div className="space-y-2">
                <label className="text-sm font-medium">Email Address</label>
                <Input defaultValue={initialData.email || ""} disabled />
                <p className="text-xs text-muted-foreground">Email is managed by your authentication provider.</p>
              </div>
              <div className="space-y-2">
                <label className="text-sm font-medium">Phone Number</label>
                <Input name="phone" defaultValue={initialData.phone || ""} placeholder="+1 (555) 000-0000" />
              </div>
              <div className="space-y-2">
                <label className="text-sm font-medium">Country</label>
                <Select name="country" defaultValue={initialData.country || "us"}>
                  <SelectTrigger>
                    <SelectValue placeholder="Select a country" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="us">United States</SelectItem>
                    <SelectItem value="uk">United Kingdom</SelectItem>
                    <SelectItem value="ca">Canada</SelectItem>
                    <SelectItem value="au">Australia</SelectItem>
                    <SelectItem value="np">Nepal</SelectItem>
                    <SelectItem value="other">Other</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
            
            <div className="space-y-2">
              <label className="text-sm font-medium">Short Bio (Optional)</label>
              <textarea 
                name="bio"
                defaultValue={initialData.bio || ""}
                className="flex min-h-[80px] w-full rounded-md border border-input bg-transparent px-3 py-2 text-sm shadow-sm placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50" 
                placeholder="A brief description of yourself..."
              ></textarea>
            </div>

            <div className="flex justify-end gap-3 pt-4 border-t border-border/50">
              <Button type="reset" variant="outline">Cancel</Button>
              <Button type="submit" disabled={isLoading}>
                {isLoading ? "Saving..." : "Save Changes"}
              </Button>
            </div>
          </CardContent>
        </Card>
      </form>
    </div>
  );
}
