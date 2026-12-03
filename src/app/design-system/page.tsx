"use client";

import { useState, useEffect } from "react";
import { 
  ArrowRight, ArrowRightLeft, CreditCard, DollarSign, Activity, Wallet, 
  Bell, Search, Menu, User, ArrowUpRight, ArrowDownRight, 
  Settings, LogOut, CheckCircle2, AlertCircle, Plus, MoreHorizontal
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from "@/components/ui/select";
import { DropdownMenu, DropdownMenuTrigger, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuGroup } from "@/components/ui/dropdown-menu";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Dialog, DialogTrigger, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { Sheet, SheetTrigger, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Tooltip, TooltipTrigger, TooltipContent, TooltipProvider } from "@/components/ui/tooltip";
import { Table, TableHeader, TableRow, TableHead, TableBody, TableCell } from "@/components/ui/table";
import { Progress } from "@/components/ui/progress";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Skeleton } from "@/components/ui/skeleton";
import { Card, CardHeader, CardTitle, CardDescription, CardContent, CardFooter } from "@/components/ui/card";
import { toast } from "sonner";
import { Toaster } from "@/components/ui/sonner";
import { AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip as RechartsTooltip, ResponsiveContainer } from "recharts";

const data = [
  { name: "Jan", total: 1200 },
  { name: "Feb", total: 2100 },
  { name: "Mar", total: 1800 },
  { name: "Apr", total: 2400 },
  { name: "May", total: 2800 },
  { name: "Jun", total: 3200 },
];

export default function DesignSystem() {
  const [mounted, setMounted] = useState(false);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setMounted(true);
  }, []);

  if (!mounted) return null;

  return (
    <TooltipProvider>
      <div className="min-h-dvh bg-background text-foreground pb-24">
        <Toaster theme="dark" />
        
        {/* Navigation / Header */}
        <header className="sticky top-0 z-50 w-full border-b border-border/40 max-md:bg-background max-md:backdrop-blur-none bg-background/80 backdrop-blur-xl">
          <div className="container mx-auto px-3 min-[360px]:px-6 h-16 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-full bg-primary flex items-center justify-center shadow-[0_0_15px_rgba(37,99,255,0.4)]">
                <Wallet className="w-4 h-4 text-white" />
              </div>
              <span className="font-semibold text-lg tracking-tight">FinSpace</span>
            </div>
            
            <nav className="hidden md:flex items-center gap-4 lg:gap-8 text-sm font-medium text-muted-foreground">
              <a href="#" className="text-foreground transition-colors">Dashboard</a>
              <a href="#" className="hover:text-foreground transition-colors">Transactions</a>
              <a href="#" className="hover:text-foreground transition-colors">Analytics</a>
              <a href="#" className="hover:text-foreground transition-colors">Cards</a>
            </nav>

            <div className="flex items-center gap-1 min-[360px]:gap-2 lg:gap-4">
              <div className="hidden md:flex relative group">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground group-focus-within:text-primary transition-colors" />
                <Input 
                  type="text" 
                  placeholder="Search..." 
                  aria-label="Search components"
                  className="md:w-44 lg:w-64 pl-9 bg-accent/50 border-transparent focus-visible:ring-1 focus-visible:ring-primary/50 transition-all duration-300 rounded-full"
                />
              </div>
              
              <Button variant="ghost" size="icon" aria-label="Notifications" className="min-h-11 min-w-11 rounded-full hover:bg-accent hover:text-primary transition-colors">
                <Bell className="w-5 h-5" />
              </Button>

              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="ghost" className="relative min-h-11 min-w-11 h-11 w-11 rounded-full">
                    <span className="sr-only">Open profile menu for </span>
                    <Avatar className="h-8 w-8 ring-1 ring-border">
                      <AvatarFallback className="bg-primary/10 text-primary">JD</AvatarFallback>
                    </Avatar>
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent className="w-56" align="end">
                  <DropdownMenuGroup>
                    <DropdownMenuLabel className="font-normal">
                      <div className="flex flex-col space-y-1">
                        <p className="text-sm font-medium leading-none">John Doe</p>
                        <p className="text-xs leading-none text-muted-foreground">john@example.com</p>
                      </div>
                    </DropdownMenuLabel>
                  </DropdownMenuGroup>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem>
                    <User className="mr-2 h-4 w-4" />
                    <span>Profile</span>
                  </DropdownMenuItem>
                  <DropdownMenuItem>
                    <Settings className="mr-2 h-4 w-4" />
                    <span>Settings</span>
                  </DropdownMenuItem>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem className="text-destructive">
                    <LogOut className="mr-2 h-4 w-4" />
                    <span>Log out</span>
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>

              {/* Mobile Menu */}
              <Sheet>
                <SheetTrigger asChild>
                  <Button variant="ghost" size="icon" aria-label="Toggle mobile menu" className="md:hidden min-h-11 min-w-11 rounded-full">
                    <Menu className="w-5 h-5" />
                  </Button>
                </SheetTrigger>
                <SheetContent side="right" className="w-[300px] sm:w-[400px]">
                  <SheetHeader>
                    <SheetTitle className="text-left">Menu</SheetTitle>
                  </SheetHeader>
                  <div className="py-6 flex flex-col gap-4">
                    <a href="#" className="text-lg font-medium text-foreground">Dashboard</a>
                    <a href="#" className="text-lg font-medium text-muted-foreground hover:text-foreground transition-colors">Transactions</a>
                    <a href="#" className="text-lg font-medium text-muted-foreground hover:text-foreground transition-colors">Analytics</a>
                    <a href="#" className="text-lg font-medium text-muted-foreground hover:text-foreground transition-colors">Cards</a>
                  </div>
                </SheetContent>
              </Sheet>
            </div>
          </div>
        </header>

        <main className="container mx-auto px-6 pt-12 space-y-24">
          
          {/* Header Section */}
          <section className="space-y-4">
            <h1 className="text-5xl md:text-6xl font-medium tracking-tighter">Design System</h1>
            <p className="text-xl text-muted-foreground max-w-2xl leading-relaxed">
              The visual foundation for a premium, calm, and highly intentional financial experience.
            </p>
          </section>

          {/* Typography & Colors */}
          <section className="grid md:grid-cols-2 gap-16">
            <div className="space-y-8">
              <h2 className="text-sm font-medium text-muted-foreground uppercase tracking-widest border-b border-border pb-2">Typography Hierarchy</h2>
              <div className="space-y-6">
                <div>
                  <p className="text-5xl font-medium tracking-tighter">Heading 1</p>
                  <p className="text-sm text-muted-foreground mt-1">5xl / Medium / Tighter tracking</p>
                </div>
                <div>
                  <h2 className="text-4xl font-medium tracking-tight">Heading 2</h2>
                  <p className="text-sm text-muted-foreground mt-1">4xl / Medium / Tight tracking</p>
                </div>
                <div>
                  <h3 className="text-2xl font-medium tracking-tight">Heading 3</h3>
                  <p className="text-sm text-muted-foreground mt-1">2xl / Medium / Tight tracking</p>
                </div>
                <div>
                  <p className="text-lg leading-relaxed text-muted-foreground">Body large. The quick brown fox jumps over the lazy dog. Generous line height for readability.</p>
                </div>
                <div>
                  <p className="font-numbers text-3xl font-medium tracking-tight">$124,592.00</p>
                  <p className="text-sm text-muted-foreground mt-1">Tabular numbers / Font variant numeric</p>
                </div>
              </div>
            </div>

            <div className="space-y-8">
              <h2 className="text-sm font-medium text-muted-foreground uppercase tracking-widest border-b border-border pb-2">Color Palette</h2>
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <div className="h-16 rounded-xl bg-background border border-border shadow-sm flex items-end p-3">
                    <span className="text-xs font-mono">Background</span>
                  </div>
                </div>
                <div className="space-y-2">
                  <div className="h-16 rounded-xl bg-card border border-border shadow-sm flex items-end p-3">
                    <span className="text-xs font-mono">Surface</span>
                  </div>
                </div>
                <div className="space-y-2">
                  <div className="h-16 rounded-xl bg-primary shadow-[0_0_20px_rgba(37,99,255,0.2)] flex items-end p-3">
                    <span className="text-xs font-mono text-primary-foreground">Primary Blue</span>
                  </div>
                </div>
                <div className="space-y-2">
                  <div className="h-16 rounded-xl bg-accent border border-border flex items-end p-3">
                    <span className="text-xs font-mono text-foreground">Accent</span>
                  </div>
                </div>
              </div>
            </div>
          </section>

          {/* Interactive Components */}
          <section className="space-y-8">
            <h2 className="text-sm font-medium text-muted-foreground uppercase tracking-widest border-b border-border pb-2">Interactive Elements</h2>
            
            <div className="grid lg:grid-cols-3 gap-8">
              <Card className="bg-card border-border shadow-none">
                <CardHeader>
                  <CardTitle className="text-lg">Buttons</CardTitle>
                  <CardDescription>Hover, active, and focus states.</CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="flex flex-wrap gap-3">
                    <Button className="min-h-11 shadow-[0_0_15px_rgba(37,99,255,0.25)] hover:shadow-[0_0_20px_rgba(37,99,255,0.4)] transition-all">Primary Action</Button>
                    <Button variant="secondary" className="min-h-11">Secondary</Button>
                    <Button variant="outline" className="min-h-11 border-border hover:bg-accent hover:text-foreground">Outline</Button>
                    <Button variant="ghost" className="min-h-11">Ghost</Button>
                  </div>
                  <div className="flex flex-wrap gap-3">
                    <Button className="min-h-11 gap-2">
                      <CreditCard className="w-4 h-4" /> With Icon
                    </Button>
                    <Button variant="outline" size="icon" aria-label="Add showcase item" className="min-h-11 min-w-11 rounded-full border-border">
                      <Plus className="w-4 h-4" />
                    </Button>
                  </div>
                </CardContent>
              </Card>

              <Card className="bg-card border-border shadow-none">
                <CardHeader>
                  <CardTitle className="text-lg">Inputs & Selects</CardTitle>
                  <CardDescription>Forms and data entry.</CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="space-y-2">
                    <Input placeholder="Email address" aria-label="Email address" className="bg-background border-border focus-visible:ring-1 focus-visible:ring-primary/50" />
                  </div>
                  <div className="space-y-2">
                    <div className="relative">
                      <DollarSign className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                      <Input placeholder="0.00" aria-label="Dollar amount" className="pl-9 bg-background border-border font-numbers focus-visible:ring-1 focus-visible:ring-primary/50" />
                    </div>
                  </div>
                  <Select>
                    <SelectTrigger aria-label="Select account" className="w-full min-h-11 bg-background border-border">
                      <SelectValue placeholder="Select account" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="main">Main Checking •••• 4201</SelectItem>
                      <SelectItem value="savings">High Yield Savings •••• 8892</SelectItem>
                      <SelectItem value="invest">Investment Account</SelectItem>
                    </SelectContent>
                  </Select>
                </CardContent>
              </Card>

              <Card className="bg-card border-border shadow-none">
                <CardHeader>
                  <CardTitle className="text-lg">Feedback & Overlay</CardTitle>
                  <CardDescription>Modals, tooltips, and toasts.</CardDescription>
                </CardHeader>
                <CardContent className="space-y-4 flex flex-col items-start">
                  <Dialog>
                    <DialogTrigger asChild>
                      <Button variant="outline" className="w-full min-h-11 justify-between">
                        Open Modal <ArrowRight className="w-4 h-4" />
                      </Button>
                    </DialogTrigger>
                    <DialogContent className="sm:max-w-[425px] bg-card border-border">
                      <DialogHeader>
                        <DialogTitle>Transfer Funds</DialogTitle>
                        <DialogDescription>
                          Move money between your accounts instantly.
                        </DialogDescription>
                      </DialogHeader>
                      <div className="grid gap-4 py-4">
                        <Input placeholder="Amount" aria-label="Transfer amount" type="number" className="font-numbers bg-background" />
                      </div>
                      <DialogFooter>
                        <Button type="submit" className="w-full min-h-11">Confirm Transfer</Button>
                      </DialogFooter>
                    </DialogContent>
                  </Dialog>

                  <Button 
                    variant="secondary" 
                    className="w-full min-h-11 justify-between"
                    onClick={() => toast.success("Payment scheduled successfully", { 
                      description: "Your transfer of $500 to Vanguard will occur on Oct 12.",
                      icon: <CheckCircle2 className="w-4 h-4 text-primary" />
                    })}
                  >
                    Show Toast <Bell className="w-4 h-4" />
                  </Button>

                  <div className="w-full flex justify-center pt-2">
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <Button variant="ghost" size="icon" aria-label="More information" className="min-h-11 min-w-11 rounded-full">
                          <AlertCircle className="w-5 h-5 text-muted-foreground" />
                        </Button>
                      </TooltipTrigger>
                      <TooltipContent className="bg-accent border-border text-foreground">
                        <p>This is a premium tooltip</p>
                      </TooltipContent>
                    </Tooltip>
                  </div>
                </CardContent>
              </Card>
            </div>
          </section>

          {/* Data Visualization & Dashboard Cards */}
          <section className="space-y-8">
            <h2 className="text-sm font-medium text-muted-foreground uppercase tracking-widest border-b border-border pb-2">Financial Views</h2>
            
            {/* KPI Cards */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {[
                { label: "Total Balance", value: "$124,592.00", trend: "+2.5%", isUp: true, icon: Wallet },
                { label: "Monthly Spending", value: "$4,230.50", trend: "-1.2%", isUp: false, icon: CreditCard },
                { label: "Investments", value: "$89,400.25", trend: "+5.4%", isUp: true, icon: Activity },
              ].map((kpi, i) => (
                <Card key={i} className="bg-card border-border shadow-none hover:border-border/80 transition-colors group">
                  <CardContent className="p-6">
                    <div className="flex justify-between items-start">
                      <div className="space-y-2">
                        <p className="text-sm font-medium text-muted-foreground">{kpi.label}</p>
                        <p className="text-3xl font-medium tracking-tight font-numbers">{kpi.value}</p>
                      </div>
                      <div className={`p-2 rounded-lg bg-background border border-border group-hover:border-primary/50 transition-colors ${i === 0 ? 'text-primary' : 'text-muted-foreground'}`}>
                        <kpi.icon className="w-5 h-5" />
                      </div>
                    </div>
                    <div className="mt-6 flex items-center gap-2 text-sm">
                      <span className={`flex items-center font-medium ${kpi.isUp ? 'text-emerald-700 dark:text-emerald-400' : 'text-primary'}`}>
                        {kpi.isUp ? <ArrowUpRight className="w-4 h-4 mr-1" /> : <ArrowDownRight className="w-4 h-4 mr-1" />}
                        {kpi.trend}
                      </span>
                      <span className="text-muted-foreground">vs last month</span>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>

            <div className="grid lg:grid-cols-3 gap-6">
              {/* Chart Section */}
              <Card className="lg:col-span-2 bg-card border-border shadow-none">
                <CardHeader className="flex flex-row items-center justify-between pb-8">
                  <div className="space-y-1">
                    <CardTitle className="text-lg">Cash Flow</CardTitle>
                    <CardDescription>Income vs Expenses over time</CardDescription>
                  </div>
                  <Tabs defaultValue="6m" className="w-auto">
                    <TabsList className="bg-background border border-border h-auto p-1">
                      <TabsTrigger value="1m" className="min-h-11 min-w-11">1M</TabsTrigger>
                      <TabsTrigger value="6m" className="min-h-11 min-w-11">6M</TabsTrigger>
                      <TabsTrigger value="1y" className="min-h-11 min-w-11">1Y</TabsTrigger>
                    </TabsList>
                  </Tabs>
                </CardHeader>
                <CardContent>
                  <div className="h-[300px] w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <AreaChart data={data} margin={{ top: 5, right: 0, left: -20, bottom: 0 }}>
                        <defs>
                          <linearGradient id="colorTotal" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="5%" stopColor="#2563FF" stopOpacity={0.3}/>
                            <stop offset="95%" stopColor="#2563FF" stopOpacity={0}/>
                          </linearGradient>
                        </defs>
                        <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#1A1D24" />
                        <XAxis 
                          dataKey="name" 
                          axisLine={false} 
                          tickLine={false} 
                          tick={{ fill: '#8A92A3', fontSize: 12 }} 
                          dy={10}
                        />
                        <YAxis 
                          axisLine={false} 
                          tickLine={false} 
                          tick={{ fill: '#8A92A3', fontSize: 12 }} 
                          tickFormatter={(value) => `$${value}`}
                        />
                        <RechartsTooltip 
                          contentStyle={{ backgroundColor: '#0A0C10', borderColor: '#1A1D24', borderRadius: '8px' }}
                          itemStyle={{ color: '#F5F7FA' }}
                        />
                        <Area 
                          type="monotone" 
                          dataKey="total" 
                          stroke="#2563FF" 
                          strokeWidth={2}
                          fillOpacity={1} 
                          fill="url(#colorTotal)" 
                        />
                      </AreaChart>
                    </ResponsiveContainer>
                  </div>
                </CardContent>
              </Card>

              {/* Transactions / List */}
              <Card className="bg-card border-border shadow-none flex flex-col">
                <CardHeader>
                  <CardTitle className="text-lg">Recent Activity</CardTitle>
                  <CardDescription>Latest transactions across accounts</CardDescription>
                </CardHeader>
                <CardContent className="flex-1">
                  <div className="space-y-6">
                    {[
                      { name: "Apple Store", cat: "Electronics", amount: "-$1,299.00", date: "Today", type: "expense" },
                      { name: "Transfer to Savings", cat: "Transfer", amount: "-$500.00", date: "Yesterday", type: "transfer-deduction" },
                      { name: "Salary Deposit", cat: "Income", amount: "+$4,200.00", date: "Oct 12", type: "income" },
                      { name: "Netflix", cat: "Entertainment", amount: "-$15.99", date: "Oct 10", type: "expense" },
                    ].map((tx, i) => {
                      const isTransfer = tx.type === 'transfer-deduction';
                      const isIncome = tx.type === 'income';
                      const colorClass = isTransfer ? 'text-orange-700 dark:text-orange-400' : isIncome ? 'text-emerald-700 dark:text-emerald-400' : 'text-rose-700 dark:text-rose-400';
                      const iconBg = isTransfer ? 'bg-orange-500/10 text-orange-700 dark:text-orange-400' : isIncome ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400' : 'bg-accent text-muted-foreground group-hover/item:text-rose-700 dark:group-hover/item:text-rose-400 group-hover/item:bg-rose-500/10';

                      return (
                        <div key={i} className="flex items-center justify-between group/item cursor-pointer hover:bg-accent/30 p-1.5 -mx-1.5 rounded-lg transition-colors">
                          <div className="flex items-center gap-3">
                            <div className={`w-10 h-10 rounded-full flex items-center justify-center transition-all duration-300 group-hover/item:scale-105 ${iconBg}`}>
                              {isTransfer ? <ArrowRightLeft className="w-4 h-4" /> : isIncome ? <DollarSign className="w-4 h-4" /> : <CreditCard className="w-4 h-4" />}
                            </div>
                            <div>
                              <p className="text-sm font-medium text-foreground">{tx.name}</p>
                              <p className="text-xs text-muted-foreground">{tx.cat} • {tx.date}</p>
                            </div>
                          </div>
                          <span className={`text-sm font-medium font-numbers ${colorClass}`}>
                            {tx.amount}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </CardContent>
                <CardFooter className="pt-4 border-t border-border/50">
                  <Button variant="ghost" className="w-full min-h-11 text-muted-foreground hover:text-foreground">
                    View All Transactions
                  </Button>
                </CardFooter>
              </Card>
            </div>
          </section>

          {/* Tables & States */}
          <section className="space-y-8">
            <h2 className="text-sm font-medium text-muted-foreground uppercase tracking-widest border-b border-border pb-2">Data Tables & States</h2>
            
            <div className="grid lg:grid-cols-2 gap-8">
              <Card className="bg-card border-border shadow-none overflow-hidden">
                <Table>
                  <TableHeader className="bg-background/50">
                    <TableRow className="border-border hover:bg-transparent">
                      <TableHead className="w-[200px]">Asset</TableHead>
                      <TableHead>Price</TableHead>
                      <TableHead>Change</TableHead>
                      <TableHead className="text-right">Action</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    <TableRow className="border-border hover:bg-accent/50 transition-colors">
                      <TableCell className="font-medium flex items-center gap-2">
                        <div className="w-6 h-6 rounded bg-primary/20 flex items-center justify-center text-blue-700 dark:text-blue-300 text-xs font-bold">AP</div>
                        Apple Inc.
                      </TableCell>
                      <TableCell className="font-numbers">$175.43</TableCell>
                      <TableCell>
                        <Badge variant="outline" className="bg-emerald-500/10 text-emerald-800 dark:text-emerald-300 border-emerald-500/20 rounded-md">
                          +1.2%
                        </Badge>
                      </TableCell>
                      <TableCell className="text-right">
                        <Button variant="ghost" size="icon" aria-label="More actions for Apple Inc." className="min-h-11 min-w-11">
                          <MoreHorizontal className="h-4 w-4" />
                        </Button>
                      </TableCell>
                    </TableRow>
                    <TableRow className="border-border hover:bg-accent/50 transition-colors">
                      <TableCell className="font-medium flex items-center gap-2">
                        <div className="w-6 h-6 rounded bg-orange-500/20 flex items-center justify-center text-orange-900 dark:text-orange-300 text-xs font-bold">MS</div>
                        Microsoft
                      </TableCell>
                      <TableCell className="font-numbers">$338.11</TableCell>
                      <TableCell>
                        <Badge variant="outline" className="bg-destructive/10 text-red-700 dark:text-red-300 border-destructive/20 rounded-md">
                          -0.4%
                        </Badge>
                      </TableCell>
                      <TableCell className="text-right">
                        <Button variant="ghost" size="icon" aria-label="More actions for Microsoft" className="min-h-11 min-w-11">
                          <MoreHorizontal className="h-4 w-4" />
                        </Button>
                      </TableCell>
                    </TableRow>
                  </TableBody>
                </Table>
              </Card>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                {/* Loading State */}
                <Card className="bg-card border-border shadow-none">
                  <CardHeader>
                    <CardTitle className="text-lg">Loading State</CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <div className="flex items-center space-x-4">
                      <Skeleton className="h-12 w-12 rounded-full bg-accent" />
                      <div className="space-y-2">
                        <Skeleton className="h-4 w-[150px] bg-accent" />
                        <Skeleton className="h-4 w-[100px] bg-accent" />
                      </div>
                    </div>
                    <Skeleton className="h-[100px] w-full rounded-xl bg-accent mt-4" />
                  </CardContent>
                </Card>

                {/* Empty State */}
                <Card className="bg-card border-border shadow-none border-dashed">
                  <CardContent className="flex flex-col items-center justify-center py-10 text-center">
                    <div className="w-12 h-12 rounded-full bg-accent flex items-center justify-center text-muted-foreground mb-4">
                      <CreditCard className="w-6 h-6" />
                    </div>
                    <h3 className="text-sm font-medium">No Cards Found</h3>
                    <p className="text-xs text-muted-foreground mt-1 mb-4">You haven&apos;t added any cards yet.</p>
                    <Button variant="outline" size="sm" className="min-h-11 border-border">Add Card</Button>
                  </CardContent>
                </Card>
              </div>
            </div>
          </section>

          {/* Goals / Progress */}
          <section className="space-y-8">
             <h2 className="text-sm font-medium text-muted-foreground uppercase tracking-widest border-b border-border pb-2">Progress & Goals</h2>
             <Card className="bg-card border-border shadow-none max-w-xl">
                <CardHeader>
                  <CardTitle className="text-lg flex justify-between items-center">
                    <span>Emergency Fund</span>
                    <span className="font-numbers text-primary">$15,000</span>
                  </CardTitle>
                  <CardDescription>Saved $9,450 of $15,000 goal</CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  <Progress value={63} aria-label="Emergency fund progress" className="h-2 bg-accent" />
                  <p className="text-xs text-muted-foreground text-right">63% Completed</p>
                </CardContent>
             </Card>
          </section>

        </main>
      </div>
    </TooltipProvider>
  );
}
