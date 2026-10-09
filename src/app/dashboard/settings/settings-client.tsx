"use client";

import React, { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { 
  Wallet, LayoutDashboard, ArrowRightLeft, Target, 
  PieChart, FileText, Settings, Bell, Upload,
  User, Sliders, Palette, Lock, Database, LogOut,
  Smartphone, Monitor, Moon, Sun, CheckCircle2,
  AlertTriangle, ShieldCheck, Download, Tag, Trash
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { ThemeToggle } from "@/components/theme-toggle";
import { Input } from "@/components/ui/input";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger, DialogFooter } from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import { useTheme } from "next-themes";
import { saveCategory } from "../actions";

export default function SettingsClient({ categories }: { categories: any[] }) {
  const [activeTab, setActiveTab] = useState("categories");
  const { theme, setTheme } = useTheme();
  const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState(false);
  
  // Custom switch component for settings
  const Toggle = ({ active, onToggle }: { active: boolean, onToggle: () => void }) => (
    <div 
      onClick={onToggle}
      className={`w-11 h-6 rounded-full p-1 cursor-pointer transition-colors ${active ? 'bg-primary' : 'bg-accent'}`}
    >
      <div className={`w-4 h-4 rounded-full bg-white transition-transform ${active ? 'translate-x-5' : 'translate-x-0'}`} />
    </div>
  );

  return (
    <>
        
        {/* Top Bar */}
        <header className="h-16 border-b border-border px-4 md:px-8 flex items-center justify-between bg-background/80 backdrop-blur-md z-10 shrink-0">
          <div className="flex items-center gap-4">
            <div className="md:hidden w-8 h-8 rounded-full bg-primary flex items-center justify-center shadow-[0_0_15px_rgba(37,99,255,0.4)]">
              <Wallet className="w-4 h-4 text-white" />
            </div>
            <h1 className="text-lg font-medium hidden sm:block">Settings</h1>
          </div>
          
          <div className="flex items-center gap-3">
            <Button variant="ghost" size="icon" className="rounded-full relative hover:bg-accent hover:text-primary transition-colors">
              <Bell size={18} />
            </Button>
            <Avatar className="h-8 w-8 border border-border">
              <AvatarFallback className="bg-primary/10 text-primary text-xs font-medium">JD</AvatarFallback>
            </Avatar>
          </div>
        </header>

        {/* Page Content */}
        <div className="flex-1 overflow-y-auto p-4 md:p-8 lg:px-12 pb-24 md:pb-12">
          
          <div className="flex flex-col md:flex-row justify-between items-start md:items-end gap-6 mb-8 shrink-0">
            <div>
              <h2 className="text-3xl md:text-4xl font-medium tracking-tight mb-2">Settings</h2>
              <p className="text-muted-foreground text-sm">Manage your profile, preferences, and account security.</p>
            </div>
          </div>

          <div className="flex flex-col lg:flex-row gap-10 lg:gap-16">
            
            {/* Settings Navigation */}
            <div className="lg:w-64 shrink-0 flex flex-row lg:flex-col gap-2 overflow-x-auto hide-scrollbar pb-4 lg:pb-0">
              <SettingsTab icon={<Tag size={18} />} label="Categories" active={activeTab === "categories"} onClick={() => setActiveTab("categories")} />
              <SettingsTab icon={<User size={18} />} label="Profile" active={activeTab === "profile"} onClick={() => setActiveTab("profile")} />
              <SettingsTab icon={<Sliders size={18} />} label="Preferences" active={activeTab === "preferences"} onClick={() => setActiveTab("preferences")} />
              <SettingsTab icon={<Palette size={18} />} label="Appearance" active={activeTab === "appearance"} onClick={() => setActiveTab("appearance")} />
              <SettingsTab icon={<Bell size={18} />} label="Notifications" active={activeTab === "notifications"} onClick={() => setActiveTab("notifications")} />
              <SettingsTab icon={<Lock size={18} />} label="Security" active={activeTab === "security"} onClick={() => setActiveTab("security")} />
              <SettingsTab icon={<Database size={18} />} label="Data & Privacy" active={activeTab === "data"} onClick={() => setActiveTab("data")} />
            </div>

            {/* Settings Content Area */}
            <div className="flex-1 max-w-3xl">

              {activeTab === "categories" && (
                <motion.div initial={{ opacity: 0, y: 15 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5 }} className="space-y-8">
                  <div>
                    <h3 className="text-lg font-medium mb-1">Categories</h3>
                    <p className="text-sm text-muted-foreground mb-6">Manage your income and expense categories.</p>
                    
                    <form action={async (formData) => {
                      await saveCategory(formData);
                    }} className="flex items-end gap-4 p-6 bg-card/10 border border-border/50 rounded-2xl mb-8">
                      <div className="flex-1 space-y-2">
                        <label className="text-sm font-medium">New Category Name</label>
                        <Input name="name" placeholder="e.g. Groceries" required />
                      </div>
                      <div className="w-40 space-y-2">
                        <label className="text-sm font-medium">Type</label>
                        <Select name="type" defaultValue="expense" required>
                          <SelectTrigger>
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="expense">Expense</SelectItem>
                            <SelectItem value="income">Income</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                      <Button type="submit">Add Category</Button>
                    </form>

                    <div className="space-y-4">
                      {categories.length === 0 ? (
                        <p className="text-sm text-muted-foreground">No custom categories found.</p>
                      ) : (
                        categories.map(cat => (
                          <div key={cat.id} className="flex items-center justify-between p-4 border border-border bg-card/5 rounded-xl">
                            <div className="flex items-center gap-3">
                              <Tag size={16} className={cat.type === 'income' ? 'text-emerald-500' : 'text-foreground'} />
                              <span className="font-medium">{cat.name}</span>
                              <Badge variant="outline">{cat.type}</Badge>
                            </div>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                </motion.div>
              )}
              
              {/* PROFILE SECTION */}
              {activeTab === "profile" && (
                <motion.div initial={{ opacity: 0, y: 15 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }} className="space-y-8">
                  <div>
                    <h3 className="text-lg font-medium mb-1">Public Profile</h3>
                    <p className="text-sm text-muted-foreground mb-6">This is how others will see you on FinSpace.</p>
                    
                    <div className="flex items-center gap-6 mb-8 p-6 bg-card/10 border border-border/50 rounded-2xl">
                      <Avatar className="h-24 w-24 border border-border">
                        <AvatarFallback className="bg-primary/10 text-primary text-2xl font-medium">JD</AvatarFallback>
                      </Avatar>
                      <div className="space-y-3">
                        <div className="flex gap-3">
                          <Button size="sm" className="bg-primary text-primary-foreground shadow-[0_0_15px_rgba(37,99,255,0.25)]">
                            Upload new picture
                          </Button>
                          <Button size="sm" variant="outline" className="border-border">Remove</Button>
                        </div>
                        <p className="text-xs text-muted-foreground">Recommended size: 800x800px. Maximum 2MB.</p>
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    <div className="space-y-2">
                      <label className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Full Name</label>
                      <Input defaultValue="John Doe" className="h-12 bg-background border-border" />
                    </div>
                    <div className="space-y-2">
                      <label className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Email Address</label>
                      <Input defaultValue="john.doe@example.com" disabled className="h-12 bg-background border-border opacity-70" />
                      <p className="text-xs text-muted-foreground">To change your email, contact support.</p>
                    </div>
                    <div className="space-y-2">
                      <label className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Base Currency</label>
                      <Select defaultValue="usd">
                        <SelectTrigger className="h-12 bg-background border-border">
                          <SelectValue placeholder="Select currency" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="usd">USD - US Dollar</SelectItem>
                          <SelectItem value="eur">EUR - Euro</SelectItem>
                          <SelectItem value="gbp">GBP - British Pound</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="space-y-2">
                      <label className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Country / Region</label>
                      <Select defaultValue="us">
                        <SelectTrigger className="h-12 bg-background border-border">
                          <SelectValue placeholder="Select country" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="us">United States</SelectItem>
                          <SelectItem value="uk">United Kingdom</SelectItem>
                          <SelectItem value="ca">Canada</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                  </div>
                  
                  <div className="pt-6 border-t border-border flex justify-end">
                    <Button className="bg-primary text-primary-foreground shadow-[0_0_15px_rgba(37,99,255,0.25)]">
                      Save Changes
                    </Button>
                  </div>
                </motion.div>
              )}

              {/* PREFERENCES SECTION */}
              {activeTab === "preferences" && (
                <motion.div initial={{ opacity: 0, y: 15 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }} className="space-y-8">
                  <div>
                    <h3 className="text-lg font-medium mb-1">Local Preferences</h3>
                    <p className="text-sm text-muted-foreground mb-6">Customize how dates, times, and numbers are displayed.</p>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    <div className="space-y-2">
                      <label className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Date Format</label>
                      <Select defaultValue="mmddyyyy">
                        <SelectTrigger className="h-12 bg-background border-border">
                          <SelectValue placeholder="Select format" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="mmddyyyy">MM/DD/YYYY</SelectItem>
                          <SelectItem value="ddmmyyyy">DD/MM/YYYY</SelectItem>
                          <SelectItem value="yyyymmdd">YYYY-MM-DD</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="space-y-2">
                      <label className="text-xs font-medium text-muted-foreground uppercase tracking-wider">First Day of Week</label>
                      <Select defaultValue="sunday">
                        <SelectTrigger className="h-12 bg-background border-border">
                          <SelectValue placeholder="Select day" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="sunday">Sunday</SelectItem>
                          <SelectItem value="monday">Monday</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="space-y-2">
                      <label className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Default Account</label>
                      <Select defaultValue="checking">
                        <SelectTrigger className="h-12 bg-background border-border">
                          <SelectValue placeholder="Select account" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="checking">Main Checking</SelectItem>
                          <SelectItem value="chase">Chase Sapphire</SelectItem>
                        </SelectContent>
                      </Select>
                      <p className="text-xs text-muted-foreground">Used automatically for new transactions.</p>
                    </div>
                  </div>
                  
                  <div className="pt-6 border-t border-border flex justify-end">
                    <Button className="bg-primary text-primary-foreground shadow-[0_0_15px_rgba(37,99,255,0.25)]">
                      Save Preferences
                    </Button>
                  </div>
                </motion.div>
              )}

              {/* APPEARANCE SECTION */}
              {activeTab === "appearance" && (
                <motion.div initial={{ opacity: 0, y: 15 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }} className="space-y-8">
                  <div>
                    <h3 className="text-lg font-medium mb-1">Appearance</h3>
                    <p className="text-sm text-muted-foreground mb-6">Customize the look and feel of the application.</p>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                    <div 
                      onClick={() => setTheme("light")}
                      className={`cursor-pointer rounded-xl border-2 p-4 flex flex-col gap-4 items-center transition-all ${
                        theme === "light" ? "border-primary bg-primary/5" : "border-border bg-card/10 hover:border-border/80"
                      }`}
                    >
                      <div className="w-full h-24 bg-[#F5F7FA] rounded-lg border border-[#E5E7EB] flex items-center justify-center">
                        <Sun size={24} className="text-[#64748B]" />
                      </div>
                      <div className="flex flex-col items-center gap-1">
                        <span className="font-medium">Light</span>
                        {theme === "light" && <CheckCircle2 size={16} className="text-primary" />}
                      </div>
                    </div>
                    
                    <div 
                      onClick={() => setTheme("dark")}
                      className={`cursor-pointer rounded-xl border-2 p-4 flex flex-col gap-4 items-center transition-all ${
                        theme === "dark" ? "border-primary bg-primary/5" : "border-border bg-card/10 hover:border-border/80"
                      }`}
                    >
                      <div className="w-full h-24 bg-[#050608] rounded-lg border border-white/10 flex items-center justify-center">
                        <Moon size={24} className="text-white" />
                      </div>
                      <div className="flex flex-col items-center gap-1">
                        <span className="font-medium">Dark</span>
                        {theme === "dark" && <CheckCircle2 size={16} className="text-primary" />}
                      </div>
                    </div>

                    <div 
                      onClick={() => setTheme("system")}
                      className={`cursor-pointer rounded-xl border-2 p-4 flex flex-col gap-4 items-center transition-all ${
                        theme === "system" ? "border-primary bg-primary/5" : "border-border bg-card/10 hover:border-border/80"
                      }`}
                    >
                      <div className="w-full h-24 bg-gradient-to-r from-[#F5F7FA] to-[#050608] rounded-lg border border-white/10 flex items-center justify-center">
                        <Monitor size={24} className="text-white/80 mix-blend-difference" />
                      </div>
                      <div className="flex flex-col items-center gap-1">
                        <span className="font-medium">System</span>
                        {theme === "system" && <CheckCircle2 size={16} className="text-primary" />}
                      </div>
                    </div>
                  </div>
                </motion.div>
              )}

              {/* NOTIFICATIONS SECTION */}
              {activeTab === "notifications" && (
                <motion.div initial={{ opacity: 0, y: 15 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }} className="space-y-8">
                  <div>
                    <h3 className="text-lg font-medium mb-1">Notifications</h3>
                    <p className="text-sm text-muted-foreground mb-6">Choose what you want to be notified about.</p>
                  </div>

                  <div className="space-y-6">
                    <NotificationToggle 
                      title="Budget Alerts" 
                      description="Get notified when you approach or exceed category budgets." 
                      defaultOn={true} 
                    />
                    <div className="w-full h-px bg-border/50" />
                    <NotificationToggle 
                      title="Spending Insights" 
                      description="Weekly AI insights about your spending patterns and subscriptions." 
                      defaultOn={true} 
                    />
                    <div className="w-full h-px bg-border/50" />
                    <NotificationToggle 
                      title="Goal Reminders" 
                      description="Nudges and updates regarding your savings goals progress." 
                      defaultOn={false} 
                    />
                    <div className="w-full h-px bg-border/50" />
                    <NotificationToggle 
                      title="Weekly Summaries" 
                      description="A comprehensive email summarizing your financial week." 
                      defaultOn={true} 
                    />
                  </div>
                </motion.div>
              )}

              {/* SECURITY SECTION */}
              {activeTab === "security" && (
                <motion.div initial={{ opacity: 0, y: 15 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }} className="space-y-10">
                  
                  <div>
                    <h3 className="text-lg font-medium mb-1">Security & Authentication</h3>
                    <p className="text-sm text-muted-foreground mb-6">Manage your password and secure your account.</p>
                    
                    <div className="space-y-4">
                      <div className="flex items-center justify-between p-4 bg-card/10 border border-border/50 rounded-xl">
                        <div>
                          <p className="font-medium">Password</p>
                          <p className="text-sm text-muted-foreground mt-1">Last changed 3 months ago</p>
                        </div>
                        <Button variant="outline" className="border-border">Update Password</Button>
                      </div>
                      
                      <div className="flex items-center justify-between p-4 bg-card/10 border border-border/50 rounded-xl">
                        <div>
                          <div className="flex items-center gap-2">
                            <p className="font-medium">Two-Factor Authentication (2FA)</p>
                            <Badge variant="outline" className="bg-emerald-500/10 text-emerald-500 border-emerald-500/20 font-normal">Enabled</Badge>
                          </div>
                          <p className="text-sm text-muted-foreground mt-1">Protect your account with an authenticator app.</p>
                        </div>
                        <Button variant="outline" className="border-border">Configure</Button>
                      </div>
                    </div>
                  </div>

                  <div>
                    <h3 className="text-lg font-medium mb-4">Active Sessions</h3>
                    <div className="space-y-4 border border-border rounded-xl bg-card/5 overflow-hidden">
                      <div className="p-4 flex items-center justify-between bg-card/20 border-b border-border">
                        <div className="flex items-center gap-4">
                          <Monitor className="text-muted-foreground" size={20} />
                          <div>
                            <p className="font-medium text-sm">MacBook Pro - Safari</p>
                            <p className="text-xs text-muted-foreground mt-0.5">San Francisco, CA • Active now</p>
                          </div>
                        </div>
                        <Badge variant="outline" className="bg-primary/10 text-primary border-primary/20">Current</Badge>
                      </div>
                      <div className="p-4 flex items-center justify-between border-b border-border">
                        <div className="flex items-center gap-4">
                          <Smartphone className="text-muted-foreground" size={20} />
                          <div>
                            <p className="font-medium text-sm">iPhone 14 Pro - FinSpace App</p>
                            <p className="text-xs text-muted-foreground mt-0.5">San Francisco, CA • Last active 2 hours ago</p>
                          </div>
                        </div>
                        <Button variant="ghost" size="sm" className="text-destructive h-8 px-2 hover:bg-destructive/10">Revoke</Button>
                      </div>
                    </div>
                  </div>

                </motion.div>
              )}

              {/* DATA SECTION */}
              {activeTab === "data" && (
                <motion.div initial={{ opacity: 0, y: 15 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }} className="space-y-10">
                  
                  <div>
                    <h3 className="text-lg font-medium mb-1">Data Management</h3>
                    <p className="text-sm text-muted-foreground mb-6">Control your financial data.</p>
                    
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-6">
                      <div className="p-5 border border-border bg-card/10 rounded-xl hover:bg-card/20 transition-colors">
                        <Download size={20} className="text-muted-foreground mb-3" />
                        <p className="font-medium mb-1">Export Data</p>
                        <p className="text-xs text-muted-foreground mb-4">Download all your transactions and history.</p>
                        <Button onClick={() => window.location.href = '/dashboard/transactions'} variant="outline" size="sm" className="w-full border-border">Go to Transactions</Button>
                      </div>
                      
                      <div className="p-5 border border-border bg-card/10 rounded-xl hover:bg-card/20 transition-colors">
                        <Upload size={20} className="text-muted-foreground mb-3" />
                        <p className="font-medium mb-1">Import Transactions</p>
                        <p className="text-xs text-muted-foreground mb-4">Upload a CSV file to add historical data.</p>
                        <Button onClick={() => window.location.href = '/dashboard/transactions'} variant="outline" size="sm" className="w-full border-border">Go to Transactions</Button>
                      </div>
                    </div>
                  </div>

                  <div className="p-6 border border-destructive/30 bg-destructive/5 rounded-2xl">
                    <div className="flex items-start gap-4">
                      <div className="p-2 bg-destructive/10 rounded-full shrink-0">
                        <AlertTriangle className="text-destructive" size={20} />
                      </div>
                      <div>
                        <h4 className="font-medium text-destructive mb-1">Danger Zone</h4>
                        <p className="text-sm text-muted-foreground mb-4 leading-relaxed">
                          Permanently delete your account and all associated data. This action cannot be undone and you will lose access immediately.
                        </p>
                        <Dialog open={isDeleteDialogOpen} onOpenChange={setIsDeleteDialogOpen}>
                          <DialogTrigger asChild>
                            <Button variant="destructive" className="shadow-none">Delete Account</Button>
                          </DialogTrigger>
                          <DialogContent className="sm:max-w-[425px] bg-background border border-border">
                            <DialogHeader>
                              <DialogTitle className="text-destructive flex items-center gap-2">
                                <AlertTriangle size={18} /> Delete Account
                              </DialogTitle>
                              <DialogDescription className="pt-2">
                                Are you absolutely sure? This will permanently delete your FinSpace account, wipe all transaction history, and remove your data from our servers.
                              </DialogDescription>
                            </DialogHeader>
                            <div className="py-4">
                              <label className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Type &quot;DELETE&quot; to confirm</label>
                              <Input className="mt-2 bg-background border-border font-mono" placeholder="DELETE" />
                            </div>
                            <DialogFooter className="gap-2 sm:gap-0">
                              <Button variant="outline" className="border-border" onClick={() => setIsDeleteDialogOpen(false)}>Cancel</Button>
                              <Button variant="destructive">Permanently Delete</Button>
                            </DialogFooter>
                          </DialogContent>
                        </Dialog>
                      </div>
                    </div>
                  </div>

                </motion.div>
              )}

            </div>
          </div>

        </div>
      </>
  );
}

// Subcomponents

function NotificationToggle({ title, description, defaultOn }: { title: string, description: string, defaultOn: boolean }) {
  const [isOn, setIsOn] = useState(defaultOn);
  return (
    <div className="flex items-center justify-between">
      <div className="pr-8">
        <p className="font-medium text-sm">{title}</p>
        <p className="text-xs text-muted-foreground mt-1">{description}</p>
      </div>
      <div 
        onClick={() => setIsOn(!isOn)}
        className={`w-11 h-6 rounded-full p-1 cursor-pointer transition-colors shrink-0 ${isOn ? 'bg-primary' : 'bg-accent border border-border'}`}
      >
        <div className={`w-4 h-4 rounded-full bg-white transition-transform ${isOn ? 'translate-x-5' : 'translate-x-0'}`} />
      </div>
    </div>
  );
}

function SettingsTab({ icon, label, active, onClick }: { icon: React.ReactNode, label: string, active: boolean, onClick: () => void }) {
  return (
    <button 
      onClick={onClick}
      className={`flex items-center gap-3 px-4 py-3 rounded-lg text-sm font-medium transition-colors w-full whitespace-nowrap ${
        active 
          ? "bg-accent text-foreground" 
          : "text-muted-foreground hover:bg-card/20 hover:text-foreground"
      }`}
    >
      <div className={`${active ? 'text-primary' : ''}`}>
        {icon}
      </div>
      {label}
    </button>
  );
}


