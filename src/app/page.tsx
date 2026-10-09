"use client";

import { useRef } from "react";
import Link from "next/link";
import { motion, useScroll, useTransform, useSpring, useInView } from "framer-motion";
import { 
  ArrowRight, Shield, PieChart, Activity, Lock, Wallet, 
  ArrowUpRight, CheckCircle2, TrendingUp, BarChart3, LineChart, ShieldCheck
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { AreaChart, Area, XAxis, YAxis, ResponsiveContainer, Tooltip as RechartsTooltip } from "recharts";

// Mock Data
const cashFlowData = [
  { name: "Jan", balance: 4200 },
  { name: "Feb", balance: 5100 },
  { name: "Mar", balance: 4800 },
  { name: "Apr", balance: 6400 },
  { name: "May", balance: 7200 },
  { name: "Jun", balance: 9100 },
];

const spendingData = [
  { category: "Housing", amount: 2400 },
  { category: "Food", amount: 800 },
  { category: "Transport", amount: 400 },
  { category: "Lifestyle", amount: 600 },
];

const FadeIn = ({ children, delay = 0, className = "" }: { children: React.ReactNode, delay?: number, className?: string }) => {
  const ref = useRef(null);
  const isInView = useInView(ref, { once: true, margin: "-100px" });
  
  return (
    <motion.div
      ref={ref}
      initial={{ opacity: 0, y: 30 }}
      animate={isInView ? { opacity: 1, y: 0 } : { opacity: 0, y: 30 }}
      transition={{ duration: 0.8, delay, ease: [0.16, 1, 0.3, 1] }}
      className={className}
    >
      {children}
    </motion.div>
  );
};

export default function LandingPage() {
  const { scrollYProgress } = useScroll();
  const smoothProgress = useSpring(scrollYProgress, { stiffness: 100, damping: 30, restDelta: 0.001 });
  
  const heroRef = useRef(null);
  const { scrollYProgress: heroScroll } = useScroll({ target: heroRef, offset: ["start start", "end start"] });
  const heroY = useTransform(heroScroll, [0, 1], [0, 150]);
  const heroOpacity = useTransform(heroScroll, [0, 1], [1, 0]);

  return (
    <div className="min-h-screen bg-background text-foreground selection:bg-primary/30 selection:text-primary-foreground overflow-hidden">
      
      {/* Top Progress Bar */}
      <motion.div 
        className="fixed top-0 left-0 right-0 h-1 bg-primary z-50 origin-left"
        style={{ scaleX: smoothProgress }}
      />

      {/* Navigation */}
      <nav className="fixed top-0 left-0 right-0 z-40 border-b border-white/5 bg-background/50 backdrop-blur-md">
        <div className="container mx-auto px-6 h-16 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-full bg-primary flex items-center justify-center shadow-[0_0_15px_rgba(37,99,255,0.4)]">
              <Wallet className="w-4 h-4 text-white" />
            </div>
            <span className="font-semibold text-lg tracking-tight">FinSpace</span>
          </div>
          <div className="hidden md:flex items-center gap-8 text-sm font-medium text-muted-foreground">
            <a href="#features" className="hover:text-foreground transition-colors">Features</a>
            <a href="#security" className="hover:text-foreground transition-colors">Security</a>
            <a href="#insights" className="hover:text-foreground transition-colors">Insights</a>
          </div>
          <div className="flex items-center gap-4">
            <Link href="/login">
              <Button variant="ghost" className="hidden sm:flex text-muted-foreground hover:text-foreground">Log In</Button>
            </Link>
            <Link href="/login">
              <Button className="shadow-[0_0_15px_rgba(37,99,255,0.25)] hover:shadow-[0_0_20px_rgba(37,99,255,0.4)] rounded-full px-6">
                Get Started
              </Button>
            </Link>
          </div>
        </div>
      </nav>

      {/* Hero Section */}
      <section ref={heroRef} className="relative pt-32 pb-20 md:pt-48 md:pb-32 overflow-hidden">
        {/* Abstract Background Glow */}
        <div className="absolute top-1/4 left-1/2 -translate-x-1/2 w-[800px] h-[400px] bg-primary/20 blur-[120px] rounded-full pointer-events-none" />
        
        <motion.div 
          style={{ y: heroY, opacity: heroOpacity }}
          className="container mx-auto px-6 relative z-10 flex flex-col items-center text-center"
        >
          <motion.div 
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.8, ease: "easeOut" }}
          >
            <Badge variant="outline" className="mb-6 rounded-full border-primary/30 bg-primary/10 text-primary px-4 py-1 text-sm font-medium">
              The New Standard in Personal Finance
            </Badge>
          </motion.div>
          
          <motion.h1 
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.8, delay: 0.1, ease: "easeOut" }}
            className="text-5xl md:text-7xl lg:text-8xl font-medium tracking-tighter max-w-4xl leading-[1.1]"
          >
            Understand your money. <br className="hidden md:block" />
            <span className="text-muted-foreground">Make better decisions.</span>
          </motion.h1>
          
          <motion.p 
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.8, delay: 0.2, ease: "easeOut" }}
            className="mt-8 text-lg md:text-xl text-muted-foreground max-w-2xl leading-relaxed"
          >
            Experience a beautifully designed, highly intentional financial dashboard that brings absolute clarity to your wealth building journey.
          </motion.p>
          
          <motion.div 
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.8, delay: 0.3, ease: "easeOut" }}
            className="mt-10 flex flex-col sm:flex-row items-center gap-4 w-full sm:w-auto"
          >
            <Link href="/login" className="w-full sm:w-auto">
              <Button size="lg" className="w-full rounded-full h-14 px-8 text-base shadow-[0_0_20px_rgba(37,99,255,0.3)] hover:shadow-[0_0_30px_rgba(37,99,255,0.5)] transition-all gap-2 group">
                Start Tracking <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
              </Button>
            </Link>
            <Link href="/dashboard" className="w-full sm:w-auto">
              <Button size="lg" variant="outline" className="w-full rounded-full h-14 px-8 text-base border-border hover:bg-accent hover:text-foreground">
                Explore Dashboard
              </Button>
            </Link>
          </motion.div>
        </motion.div>

        {/* Hero Dashboard Preview */}
        <motion.div 
          initial={{ opacity: 0, y: 100, rotateX: 10 }}
          animate={{ opacity: 1, y: 0, rotateX: 0 }}
          transition={{ duration: 1.2, delay: 0.5, ease: [0.16, 1, 0.3, 1] }}
          className="container mx-auto px-4 md:px-6 mt-20 md:mt-32 relative z-20 perspective-[2000px]"
        >
          <div className="relative rounded-2xl border border-white/10 bg-card/40 backdrop-blur-2xl shadow-2xl overflow-hidden ring-1 ring-white/5">
            <div className="absolute top-0 inset-x-0 h-px bg-gradient-to-r from-transparent via-primary/50 to-transparent" />
            
            {/* Dashboard Mockup Grid */}
            <div className="p-4 md:p-8 grid grid-cols-1 md:grid-cols-12 gap-6">
              
              {/* Main Balance Card */}
              <div className="md:col-span-8 flex flex-col gap-6">
                <Card className="bg-background/50 border-white/5 shadow-none rounded-xl">
                  <CardContent className="p-6 md:p-8">
                    <div className="flex justify-between items-start mb-8">
                      <div>
                        <p className="text-sm font-medium text-muted-foreground uppercase tracking-widest mb-2">Total Net Worth</p>
                        <h2 className="text-4xl md:text-5xl font-medium font-numbers tracking-tight">$124,592.00</h2>
                      </div>
                      <Badge variant="outline" className="bg-emerald-500/10 text-emerald-500 border-emerald-500/20 text-sm py-1 px-3">
                        <TrendingUp className="w-4 h-4 mr-1" /> +12.5%
                      </Badge>
                    </div>
                    
                    <div className="h-[200px] w-full">
                      <ResponsiveContainer width="100%" height="100%">
                        <AreaChart data={cashFlowData}>
                          <defs>
                            <linearGradient id="colorBalance" x1="0" y1="0" x2="0" y2="1">
                              <stop offset="5%" stopColor="#2563FF" stopOpacity={0.4}/>
                              <stop offset="95%" stopColor="#2563FF" stopOpacity={0}/>
                            </linearGradient>
                          </defs>
                          <XAxis dataKey="name" hide />
                          <YAxis hide domain={['dataMin - 1000', 'dataMax + 1000']} />
                          <RechartsTooltip 
                            contentStyle={{ backgroundColor: '#0A0C10', borderColor: '#1A1D24', borderRadius: '8px' }}
                            itemStyle={{ color: '#F5F7FA' }}
                            cursor={{ stroke: '#2563FF', strokeWidth: 1, strokeDasharray: '4 4' }}
                          />
                          <Area type="monotone" dataKey="balance" stroke="#2563FF" strokeWidth={3} fillOpacity={1} fill="url(#colorBalance)" />
                        </AreaChart>
                      </ResponsiveContainer>
                    </div>
                  </CardContent>
                </Card>

                {/* Sub Cards Row */}
                <div className="grid grid-cols-2 gap-6">
                  <Card className="bg-background/50 border-white/5 shadow-none rounded-xl">
                    <CardContent className="p-5 flex items-center justify-between">
                      <div>
                        <p className="text-sm text-muted-foreground">Monthly Income</p>
                        <p className="text-xl font-medium font-numbers mt-1">$8,240.00</p>
                      </div>
                      <div className="w-10 h-10 rounded-full bg-primary/10 flex items-center justify-center text-primary">
                        <ArrowUpRight className="w-5 h-5" />
                      </div>
                    </CardContent>
                  </Card>
                  <Card className="bg-background/50 border-white/5 shadow-none rounded-xl">
                    <CardContent className="p-5 flex items-center justify-between">
                      <div>
                        <p className="text-sm text-muted-foreground">Monthly Expenses</p>
                        <p className="text-xl font-medium font-numbers mt-1">$3,420.50</p>
                      </div>
                      <div className="w-10 h-10 rounded-full bg-background border border-border flex items-center justify-center text-muted-foreground">
                        <ArrowRight className="w-5 h-5" />
                      </div>
                    </CardContent>
                  </Card>
                </div>
              </div>

              {/* Side Panel */}
              <div className="md:col-span-4 flex flex-col gap-6">
                <Card className="bg-background/50 border-white/5 shadow-none rounded-xl flex-1 flex flex-col">
                  <CardContent className="p-6 flex-1 flex flex-col">
                    <h3 className="text-sm font-medium text-muted-foreground uppercase tracking-widest mb-6">Spending Breakdown</h3>
                    <div className="flex-1 flex flex-col justify-center gap-6">
                      {spendingData.map((item, i) => (
                        <div key={i} className="space-y-2">
                          <div className="flex justify-between text-sm">
                            <span className="font-medium">{item.category}</span>
                            <span className="text-muted-foreground font-numbers">${item.amount}</span>
                          </div>
                          <div className="h-2 w-full bg-accent rounded-full overflow-hidden">
                            <motion.div 
                              initial={{ width: 0 }}
                              whileInView={{ width: `${(item.amount / 4200) * 100}%` }}
                              transition={{ duration: 1, delay: 0.5 + (i * 0.1) }}
                              viewport={{ once: true }}
                              className={`h-full rounded-full ${i === 0 ? 'bg-primary' : 'bg-muted-foreground/40'}`}
                            />
                          </div>
                        </div>
                      ))}
                    </div>
                  </CardContent>
                </Card>
              </div>

            </div>
          </div>
        </motion.div>
      </section>

      {/* Financial Overview / Features */}
      <section id="features" className="py-24 md:py-32 relative">
        <div className="container mx-auto px-6">
          <FadeIn>
            <div className="text-center max-w-3xl mx-auto mb-20">
              <h2 className="text-3xl md:text-5xl font-medium tracking-tight mb-6">Absolute clarity on every transaction.</h2>
              <p className="text-lg text-muted-foreground">
                We replaced cluttered spreadsheets with an intuitive, highly visual experience that categorizes and analyzes your spending in real-time.
              </p>
            </div>
          </FadeIn>

          <div className="grid md:grid-cols-3 gap-8">
            <FadeIn delay={0.1}>
              <div className="p-8 rounded-2xl bg-card/40 border border-white/5 hover:border-primary/30 transition-colors group">
                <div className="w-12 h-12 rounded-full bg-primary/10 flex items-center justify-center text-primary mb-6 group-hover:scale-110 transition-transform">
                  <BarChart3 className="w-6 h-6" />
                </div>
                <h3 className="text-xl font-medium mb-3">Expense Tracking</h3>
                <p className="text-muted-foreground leading-relaxed">
                  Automatically sync and categorize your transactions. See exactly where your money goes without manual entry.
                </p>
              </div>
            </FadeIn>
            <FadeIn delay={0.2}>
              <div className="p-8 rounded-2xl bg-card/40 border border-white/5 hover:border-primary/30 transition-colors group">
                <div className="w-12 h-12 rounded-full bg-primary/10 flex items-center justify-center text-primary mb-6 group-hover:scale-110 transition-transform">
                  <PieChart className="w-6 h-6" />
                </div>
                <h3 className="text-xl font-medium mb-3">Budget Management</h3>
                <p className="text-muted-foreground leading-relaxed">
                  Set dynamic budgets that adapt to your lifestyle. Get gentle nudges before you overspend.
                </p>
              </div>
            </FadeIn>
            <FadeIn delay={0.3}>
              <div className="p-8 rounded-2xl bg-card/40 border border-white/5 hover:border-primary/30 transition-colors group">
                <div className="w-12 h-12 rounded-full bg-primary/10 flex items-center justify-center text-primary mb-6 group-hover:scale-110 transition-transform">
                  <LineChart className="w-6 h-6" />
                </div>
                <h3 className="text-xl font-medium mb-3">Savings Goals</h3>
                <p className="text-muted-foreground leading-relaxed">
                  Create visual targets for vacations, emergencies, or investments, and watch your progress grow daily.
                </p>
              </div>
            </FadeIn>
          </div>
        </div>
      </section>

      {/* Deep Insights / Storytelling */}
      <section id="insights" className="py-24 md:py-32 bg-accent/20 border-y border-white/5 overflow-hidden">
        <div className="container mx-auto px-6">
          <div className="grid lg:grid-cols-2 gap-16 items-center">
            <FadeIn>
              <div className="space-y-8">
                <Badge variant="outline" className="rounded-full border-primary/30 bg-primary/10 text-primary px-4 py-1">AI-Powered Insights</Badge>
                <h2 className="text-3xl md:text-5xl font-medium tracking-tight">Your personal financial analyst.</h2>
                <p className="text-lg text-muted-foreground leading-relaxed">
                  Go beyond simple charts. Our intelligent system analyzes your historical data to predict upcoming expenses, highlight subscription creep, and suggest optimal savings rates based on your specific goals.
                </p>
                
                <ul className="space-y-4 pt-4">
                  {[
                    "Predictive cash flow modeling",
                    "Automated subscription detection",
                    "Smart anomaly alerts for unusual charges"
                  ].map((item, i) => (
                    <li key={i} className="flex items-center gap-3">
                      <CheckCircle2 className="w-5 h-5 text-primary" />
                      <span className="font-medium text-foreground/90">{item}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </FadeIn>
            
            <FadeIn delay={0.2} className="relative">
              {/* Abstract decorative elements */}
              <div className="absolute -inset-4 bg-primary/10 blur-[80px] rounded-full" />
              
              <div className="relative bg-card/80 backdrop-blur-xl border border-white/10 rounded-2xl p-6 shadow-2xl">
                <div className="flex items-center justify-between mb-6 border-b border-border pb-4">
                  <h4 className="font-medium">Monthly Insight</h4>
                  <span className="text-xs text-muted-foreground">Generated Today</span>
                </div>
                <div className="space-y-6">
                  <div className="p-4 bg-primary/10 border border-primary/20 rounded-xl flex gap-4">
                    <Activity className="w-6 h-6 text-primary shrink-0 mt-1" />
                    <div>
                      <h5 className="font-medium text-primary mb-1">Subscription Creep Detected</h5>
                      <p className="text-sm text-foreground/80 leading-relaxed">
                        Your monthly recurring charges have increased by $45 over the last 3 months. Review your active subscriptions to optimize spending.
                      </p>
                    </div>
                  </div>
                  
                  <div className="space-y-3">
                    <div className="flex justify-between text-sm">
                      <span className="text-muted-foreground">Streaming Services</span>
                      <span className="font-numbers text-destructive">+$15.00</span>
                    </div>
                    <div className="flex justify-between text-sm">
                      <span className="text-muted-foreground">Software Tools</span>
                      <span className="font-numbers text-destructive">+$30.00</span>
                    </div>
                  </div>
                  
                  <Button className="w-full bg-accent text-foreground hover:bg-accent/80 border border-border">
                    Review Subscriptions
                  </Button>
                </div>
              </div>
            </FadeIn>
          </div>
        </div>
      </section>

      {/* Security Section */}
      <section id="security" className="py-24 md:py-32">
        <div className="container mx-auto px-6 text-center">
          <FadeIn>
            <div className="w-16 h-16 rounded-2xl bg-card border border-white/10 flex items-center justify-center mx-auto mb-8 shadow-[0_0_30px_rgba(255,255,255,0.05)]">
              <Shield className="w-8 h-8 text-foreground" />
            </div>
            <h2 className="text-3xl md:text-5xl font-medium tracking-tight mb-6">Bank-level security. <br/>Without the bank.</h2>
            <p className="text-lg text-muted-foreground max-w-2xl mx-auto mb-12 leading-relaxed">
              Your financial data is encrypted at rest and in transit. We use read-only access to connect with your institutions, meaning nobody can move your money—not even us.
            </p>
            
            <div className="flex flex-wrap justify-center gap-4">
              <Badge variant="outline" className="border-border bg-card px-4 py-2 text-sm">
                <Lock className="w-4 h-4 mr-2 text-muted-foreground" /> 256-bit Encryption
              </Badge>
              <Badge variant="outline" className="border-border bg-card px-4 py-2 text-sm">
                <ShieldCheck className="w-4 h-4 mr-2 text-muted-foreground" /> Read-Only Access
              </Badge>
              <Badge variant="outline" className="border-border bg-card px-4 py-2 text-sm">
                <CheckCircle2 className="w-4 h-4 mr-2 text-muted-foreground" /> SOC2 Compliant
              </Badge>
            </div>
          </FadeIn>
        </div>
      </section>

      {/* Final CTA */}
      <section className="py-24 md:py-32 relative overflow-hidden border-t border-white/5">
        <div className="absolute inset-0 bg-primary/5" />
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[600px] h-[600px] bg-primary/20 blur-[150px] rounded-full pointer-events-none" />
        
        <div className="container mx-auto px-6 relative z-10 text-center">
          <FadeIn>
            <h2 className="text-4xl md:text-6xl font-medium tracking-tighter mb-8">Take control of your wealth.</h2>
            <p className="text-xl text-muted-foreground mb-10 max-w-2xl mx-auto">
              Join thousands of users who have transformed their relationship with money using our beautifully engineered platform.
            </p>
            <Link href="/login">
              <Button size="lg" className="rounded-full h-14 px-10 text-base shadow-[0_0_20px_rgba(37,99,255,0.3)] hover:shadow-[0_0_30px_rgba(37,99,255,0.5)] transition-all">
                Create Free Account
              </Button>
            </Link>
            <p className="mt-6 text-sm text-muted-foreground">No credit card required. Setup takes 2 minutes.</p>
          </FadeIn>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-white/5 bg-background pt-16 pb-8">
        <div className="container mx-auto px-6">
          <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-5 gap-8 mb-16">
            <div className="col-span-2 lg:col-span-2">
              <div className="flex items-center gap-2 mb-6">
                <div className="w-6 h-6 rounded-full bg-primary flex items-center justify-center">
                  <Wallet className="w-3 h-3 text-white" />
                </div>
                <span className="font-semibold tracking-tight">FinSpace</span>
              </div>
              <p className="text-muted-foreground text-sm max-w-xs leading-relaxed">
                The premium financial dashboard designed for clarity, intention, and wealth building.
              </p>
            </div>
            
            <div>
              <h4 className="font-medium mb-4">Product</h4>
              <ul className="space-y-3 text-sm text-muted-foreground">
                <li><a href="#" className="hover:text-foreground transition-colors">Features</a></li>
                <li><a href="#" className="hover:text-foreground transition-colors">Pricing</a></li>
                <li><a href="#" className="hover:text-foreground transition-colors">Security</a></li>
                <li><a href="#" className="hover:text-foreground transition-colors">Integrations</a></li>
              </ul>
            </div>
            
            <div>
              <h4 className="font-medium mb-4">Company</h4>
              <ul className="space-y-3 text-sm text-muted-foreground">
                <li><a href="#" className="hover:text-foreground transition-colors">About Us</a></li>
                <li><a href="#" className="hover:text-foreground transition-colors">Careers</a></li>
                <li><a href="#" className="hover:text-foreground transition-colors">Blog</a></li>
                <li><a href="#" className="hover:text-foreground transition-colors">Contact</a></li>
              </ul>
            </div>
            
            <div>
              <h4 className="font-medium mb-4">Legal</h4>
              <ul className="space-y-3 text-sm text-muted-foreground">
                <li><a href="#" className="hover:text-foreground transition-colors">Privacy Policy</a></li>
                <li><a href="#" className="hover:text-foreground transition-colors">Terms of Service</a></li>
                <li><a href="#" className="hover:text-foreground transition-colors">Cookie Policy</a></li>
              </ul>
            </div>
          </div>
          
          <div className="pt-8 border-t border-white/5 flex flex-col md:flex-row items-center justify-between gap-4">
            <p className="text-sm text-muted-foreground">© 2026 FinSpace Inc. All rights reserved.</p>
            <div className="flex gap-4">
              <a href="#" className="text-muted-foreground hover:text-foreground transition-colors text-sm">Twitter</a>
              <a href="#" className="text-muted-foreground hover:text-foreground transition-colors text-sm">GitHub</a>
              <a href="#" className="text-muted-foreground hover:text-foreground transition-colors text-sm">LinkedIn</a>
            </div>
          </div>
        </div>
      </footer>

    </div>
  );
}
