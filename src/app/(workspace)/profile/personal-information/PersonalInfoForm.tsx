"use client";

import React, { useState, useRef, useMemo, useEffect } from "react";
import { useRouter } from "next/navigation";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { AvatarCropDialog } from "@/components/profile/avatar-crop-dialog";
import { ConfirmDialog } from "@/components/modals/confirm-dialog";
import { Move } from "lucide-react";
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
  const router = useRouter();
  const [isLoading, setIsLoading] = useState(false);
  const [avatarUrl, setAvatarUrl] = useState(initialData.avatarUrl || "");
  const [fullName, setFullName] = useState(initialData.fullName || "");
  const [phone, setPhone] = useState(initialData.phone || "");
  const [country, setCountry] = useState(initialData.country || "us");
  const [bio, setBio] = useState(initialData.bio || "");
  const [isUploadingAvatar, setIsUploadingAvatar] = useState(false);
  const [cropImageSrc, setCropImageSrc] = useState("");
  const [isCropOpen, setIsCropOpen] = useState(false);
  const [showUnsavedDialog, setShowUnsavedDialog] = useState(false);
  const [pendingNavUrl, setPendingNavUrl] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const isSubmittingRef = useRef(false);

  const isDirty = useMemo(() => {
    return (
      (avatarUrl || "") !== (initialData.avatarUrl || "") ||
      fullName.trim() !== (initialData.fullName || "").trim() ||
      phone.trim() !== (initialData.phone || "").trim() ||
      country !== (initialData.country || "us") ||
      bio.trim() !== (initialData.bio || "").trim()
    );
  }, [avatarUrl, fullName, phone, country, bio, initialData]);

  // Warn on browser reload, tab close, or window navigation
  useEffect(() => {
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      if (isDirty && !isSubmittingRef.current) {
        e.preventDefault();
        e.returnValue = "";
      }
    };
    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => window.removeEventListener("beforeunload", handleBeforeUnload);
  }, [isDirty]);

  // Intercept in-app link clicks when there are unsaved changes
  useEffect(() => {
    if (!isDirty) return;

    const handleClick = (e: MouseEvent) => {
      if (isSubmittingRef.current) return;
      const target = e.target as HTMLElement | null;
      const anchor = target?.closest("a");
      if (!anchor || !anchor.href) return;

      try {
        const targetUrl = new URL(anchor.href, window.location.href);
        if (
          targetUrl.origin === window.location.origin &&
          targetUrl.pathname !== window.location.pathname
        ) {
          e.preventDefault();
          e.stopPropagation();
          setPendingNavUrl(anchor.href);
          setShowUnsavedDialog(true);
        }
      } catch {}
    };

    document.addEventListener("click", handleClick, true);
    return () => {
      document.removeEventListener("click", handleClick, true);
    };
  }, [isDirty]);

  const getInitials = (email?: string, name?: string) => {
    if (name) return name.split(' ').map((n: string) => n[0]).join('').toUpperCase().slice(0, 2);
    if (email) return email[0].toUpperCase();
    return 'U';
  };

  const handleAvatarFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > 4 * 1024 * 1024) {
      toast.error("Image file size must be less than 4MB");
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
      // Open crop dialog so the user can drag and adjust their photo
      setCropImageSrc(base64Url);
      setIsCropOpen(true);
    } catch {
      toast.error("Failed to upload image");
    } finally {
      setIsUploadingAvatar(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const handleCropApply = (croppedBase64: string) => {
    setAvatarUrl(croppedBase64);
    toast.info("Photo updated. Click 'Save Changes' to save your profile.");
  };

  const handleRemoveAvatar = () => {
    setAvatarUrl("");
    toast.info("Photo removed. Click 'Save Changes' to save your profile.");
  };

  const handleCancel = () => {
    if (isDirty) {
      setPendingNavUrl("/profile");
      setShowUnsavedDialog(true);
    } else {
      router.push("/profile");
    }
  };

  const handleConfirmLeave = () => {
    isSubmittingRef.current = true;
    setShowUnsavedDialog(false);
    if (pendingNavUrl) {
      router.push(pendingNavUrl);
    } else {
      router.push("/profile");
    }
  };

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    try {
      setIsLoading(true);
      isSubmittingRef.current = true;
      const formData = new FormData();
      formData.set("fullName", fullName.trim());
      formData.set("phone", phone.trim());
      formData.set("country", country);
      formData.set("bio", bio.trim());
      formData.set("avatarUrl", avatarUrl || "");

      await updatePersonalInfo(formData);
      toast.success("Profile updated successfully");
      router.push("/profile");
      router.refresh();
    } catch (err: any) {
      isSubmittingRef.current = false;
      toast.error(err?.message || "Failed to update profile");
    } finally {
      setIsLoading(false);
    }
  }

  return (
    <div className="space-y-6 max-w-3xl">
      <Card>
        <CardHeader>
          <CardTitle>Profile Picture</CardTitle>
          <CardDescription>This is how others will see you on the platform.</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="flex flex-col min-[380px]:flex-row min-[380px]:items-center gap-4 sm:gap-6">
            <div className="relative group h-24 w-24 rounded-full overflow-hidden shrink-0">
              <button
                type="button"
                onClick={() => {
                  if (avatarUrl) {
                    setCropImageSrc(avatarUrl);
                    setIsCropOpen(true);
                  } else {
                    fileInputRef.current?.click();
                  }
                }}
                aria-label={avatarUrl ? "Click to adjust profile photo" : "Click to upload profile photo"}
                title={avatarUrl ? "Click to adjust photo" : "Click to upload picture"}
                className="absolute inset-0 z-10 cursor-pointer rounded-full focus:outline-none focus:ring-2 focus:ring-primary focus:ring-offset-2 border-0 p-0 bg-transparent"
              />
              <Avatar className="h-24 w-24 border border-border">
                {avatarUrl && <AvatarImage src={avatarUrl} />}
                <AvatarFallback className="bg-primary/10 text-primary text-2xl font-medium">
                  {getInitials(initialData.email, fullName || initialData.fullName)}
                </AvatarFallback>
              </Avatar>

              {avatarUrl && (
                <div className="absolute inset-0 bg-black/50 text-white rounded-full opacity-0 group-hover:opacity-100 transition-opacity flex flex-col items-center justify-center text-[11px] font-medium pointer-events-none">
                  <Move size={18} className="mb-0.5" />
                  <span>Adjust</span>
                </div>
              )}
            </div>

            <div className="space-y-3 min-w-0 flex-1">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={handleAvatarFileChange}
              />
              <div className="flex flex-wrap gap-2.5">
                <Button 
                  size="sm" 
                  type="button" 
                  disabled={isUploadingAvatar}
                  onClick={() => fileInputRef.current?.click()}
                  className="cursor-pointer"
                >
                  {isUploadingAvatar ? "Processing..." : "Upload new picture"}
                </Button>
                <Button 
                  size="sm" 
                  variant="outline" 
                  type="button"
                  disabled={!avatarUrl || isUploadingAvatar}
                  onClick={handleRemoveAvatar}
                  className="cursor-pointer"
                >
                  Remove
                </Button>
              </div>
              <p className="text-xs text-muted-foreground">
                At least 256x256px. Max 4MB.
              </p>
            </div>
          </div>
        </CardContent>
      </Card>

      <form onSubmit={handleSubmit}>
        <Card>
          <CardHeader>
            <CardTitle>Personal Details</CardTitle>
            <CardDescription>Update your name and contact information.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-x-6 gap-y-5">
              <div className="space-y-1.5">
                <label htmlFor="profile-full-name" className="text-sm font-medium text-foreground">Full Name</label>
                <Input 
                  id="profile-full-name"
                  name="fullName" 
                  value={fullName} 
                  onChange={(e) => setFullName(e.target.value)} 
                  placeholder="John Doe" 
                  required 
                  className="h-9 rounded-lg"
                />
              </div>
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label htmlFor="profile-email" className="text-sm font-medium text-foreground">Email Address</label>
                  <span className="text-[11px] text-muted-foreground">Managed by auth provider</span>
                </div>
                <Input id="profile-email" defaultValue={initialData.email || ""} disabled className="h-9 rounded-lg bg-muted/40 cursor-not-allowed" />
              </div>
              <div className="space-y-1.5">
                <label htmlFor="profile-phone" className="text-sm font-medium text-foreground">Phone Number</label>
                <Input 
                  id="profile-phone"
                  name="phone" 
                  value={phone} 
                  onChange={(e) => setPhone(e.target.value)} 
                  placeholder="+1 (555) 000-0000" 
                  className="h-9 rounded-lg"
                />
              </div>
              <div className="space-y-1.5">
                <label htmlFor="profile-country" className="text-sm font-medium text-foreground">Country</label>
                <Select value={country} onValueChange={(val) => { if (val) setCountry(val); }}>
                  <SelectTrigger id="profile-country" aria-label="Country" className="h-9 w-full max-w-xs rounded-lg text-base lg:text-sm">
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
            
            <div className="space-y-1.5">
              <label htmlFor="profile-bio" className="text-sm font-medium text-foreground">Short Bio (Optional)</label>
              <textarea 
                id="profile-bio"
                name="bio"
                value={bio}
                onChange={(e) => setBio(e.target.value)}
                className="flex min-h-[90px] w-full rounded-lg border border-input bg-transparent px-3 py-2 text-base lg:text-sm shadow-xs placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50" 
                placeholder="A brief description of yourself..."
              />
            </div>

            <div className="flex justify-end gap-3 pt-4 border-t border-border/50">
              <Button
                type="button"
                variant="outline"
                onClick={handleCancel}
                className="cursor-pointer px-4 border-border/80 bg-background/50 hover:bg-accent/80 hover:text-foreground hover:border-border hover:shadow-xs active:scale-95 transition-all duration-200"
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={isLoading}
                className="cursor-pointer bg-primary text-primary-foreground hover:bg-primary/90 px-4 active:scale-95 transition-all duration-200 shadow-xs"
              >
                {isLoading ? "Saving..." : "Save Changes"}
              </Button>
            </div>
          </CardContent>
        </Card>
      </form>

      <AvatarCropDialog
        open={isCropOpen}
        onOpenChange={setIsCropOpen}
        imageSrc={cropImageSrc}
        onApply={handleCropApply}
      />

      <ConfirmDialog
        open={showUnsavedDialog}
        onOpenChange={setShowUnsavedDialog}
        title="Unsaved Changes"
        description="You have unsaved changes on your profile. If you leave now, your changes will be discarded."
        confirmLabel="Leave without saving"
        cancelLabel="Keep editing"
        variant="destructive"
        onConfirm={handleConfirmLeave}
      />
    </div>
  );
}
