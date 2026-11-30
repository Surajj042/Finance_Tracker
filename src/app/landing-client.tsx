"use client";

import { useRef, useState, useEffect } from "react";
import Link from "next/link";
import Image from "next/image";
import { motion, useScroll, useTransform, useInView, AnimatePresence } from "framer-motion";
import { ArrowRight, Activity, Shield, Lock, Menu, X, ArrowUpRight, Sparkles } from "lucide-react";
import { Playfair_Display } from "next/font/google";
import { Button } from "@/components/ui/button";
import { ThemeToggle } from "@/components/theme-toggle";

const playfair = Playfair_Display({ subsets: ["latin"], weight: ["400", "500", "600", "700"] });

const Navigation = () => {
  const [scrolled, setScrolled] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  useEffect(() => {
    const handleScroll = () => {
      setScrolled(window.scrollY > 50);
    };
    window.addEventListener("scroll", handleScroll);
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  return (
    <>
      <header className={`fixed top-0 left-0 right-0 z-50 transition-all duration-700 ease-in-out ${scrolled ? 'bg-background/80 backdrop-blur-md border-b border-white/5 py-4' : 'bg-transparent py-8'}`}>
        <div className="container mx-auto px-6 md:px-12 flex items-center justify-between">
          <div className="flex items-center gap-3 z-50">
            <Link href="/" className={`flex items-center transition-colors duration-500 hover:opacity-80 ${scrolled || mobileMenuOpen ? 'text-foreground' : 'text-white'}`}>
              <svg className="h-12 w-auto shrink-0" viewBox="0 0 600 120" fill="none" xmlns="http://www.w3.org/2000/svg">
                <path d="M60 30L90 60H68V90H52V60H30L60 30Z" fill="var(--color-primary, #5B8CFF)"/>
                <rect x="30" y="30" width="15" height="15" fill="currentColor"/>
                <text x="120" y="80" fontFamily="-apple-system, BlinkMacSystemFont, 'Inter', sans-serif" fontWeight="700" fontSize="48" fill="currentColor" letterSpacing="-1.5">FinSpace</text>
              </svg>
            </Link>
          </div>

          {/* Desktop Nav */}
          <nav className="hidden md:flex items-center gap-10">
            <Link href="#experience" className={`link-underline text-xs uppercase tracking-widest font-medium transition-colors duration-300 ${scrolled ? 'text-foreground/70 hover:text-foreground' : 'text-white/70 hover:text-white'}`}>The Experience</Link>
            <Link href="#features" className={`link-underline text-xs uppercase tracking-widest font-medium transition-colors duration-300 ${scrolled ? 'text-foreground/70 hover:text-foreground' : 'text-white/70 hover:text-white'}`}>Philosophy</Link>
            <Link href="#security" className={`link-underline text-xs uppercase tracking-widest font-medium transition-colors duration-300 ${scrolled ? 'text-foreground/70 hover:text-foreground' : 'text-white/70 hover:text-white'}`}>Trust</Link>
          </nav>

          <div className="hidden md:flex items-center gap-6">
            <Link href="/login" className={`link-underline text-sm transition-colors duration-300 ${scrolled ? 'text-foreground/80 hover:text-foreground' : 'text-white/80 hover:text-white'}`}>
              Login
            </Link>
            <Link href="/signup">
              <Button className={`rounded-xl px-6 py-5 hover-lift text-xs uppercase tracking-widest transition-all duration-500 ${scrolled ? 'bg-foreground text-background hover:bg-foreground/90' : 'bg-white text-black hover:bg-white/90'}`}>
                Get started
              </Button>
            </Link>
            <ThemeToggle className={scrolled ? 'text-foreground hover:bg-foreground/10' : 'text-white hover:bg-white/10'} />
          </div>

          {/* Mobile Menu & Theme Toggle */}
          <div className="flex md:hidden items-center gap-2 z-50">
            <ThemeToggle className={scrolled || mobileMenuOpen ? 'text-foreground hover:bg-foreground/10' : 'text-white hover:bg-white/10'} />
            <button
              className={`min-h-11 min-w-11 flex items-center justify-center p-2 rounded-lg transition-colors ${scrolled || mobileMenuOpen ? 'text-foreground' : 'text-white'}`}
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              aria-label="Toggle Menu"
            >
              {mobileMenuOpen ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
            </button>
          </div>
        </div>
      </header>
      
      {/* Mobile Menu Overlay */}
      <AnimatePresence>
        {mobileMenuOpen && (
          <motion.div 
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.4 }}
            className="fixed inset-0 z-40 bg-background flex flex-col pt-32 px-8"
          >
            <nav className="flex flex-col gap-8 text-3xl font-light">
              <a href="#experience" onClick={() => setMobileMenuOpen(false)} className={`${playfair.className} text-foreground`}>The Experience</a>
              <a href="#features" onClick={() => setMobileMenuOpen(false)} className={`${playfair.className} text-foreground`}>Philosophy</a>
              <a href="#security" onClick={() => setMobileMenuOpen(false)} className={`${playfair.className} text-foreground`}>Trust</a>
              <div className="h-px bg-border my-2" />
              <Link href="/login" onClick={() => setMobileMenuOpen(false)} className="text-xl link-underline self-start">Login</Link>
              <Link href="/signup" onClick={() => setMobileMenuOpen(false)}>
                <Button size="lg" className="w-full rounded-xl hover-lift text-sm uppercase tracking-widest mt-4 h-14">Get started</Button>
              </Link>
              <div className="flex items-center justify-between pt-4 text-foreground border-t border-border mt-2">
                <span className="text-sm font-medium uppercase tracking-wider text-muted-foreground">Appearance</span>
                <ThemeToggle />
              </div>
            </nav>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
};

const FadeIn = ({ children, delay = 0, className = "" }: { children: React.ReactNode, delay?: number, className?: string }) => {
  const ref = useRef(null);
  const isInView = useInView(ref, { once: true, margin: "-10%" });
  
  return (
    <motion.div
      ref={ref}
      initial={{ opacity: 0, y: 30 }}
      animate={isInView ? { opacity: 1, y: 0 } : { opacity: 0, y: 30 }}
      transition={{ duration: 1.2, delay, ease: [0.16, 1, 0.3, 1] }}
      className={className}
    >
      {children}
    </motion.div>
  );
};

export default function LandingPageClient() {
  const heroRef = useRef(null);
  const { scrollYProgress } = useScroll({
    target: heroRef,
    offset: ["start start", "end start"]
  });
  
  const y = useTransform(scrollYProgress, [0, 1], ["0%", "40%"]);
  const opacity = useTransform(scrollYProgress, [0, 0.8], [1, 0]);

  return (
    <main className="min-h-screen bg-background text-foreground selection:bg-primary/20">
      <Navigation />
      
      {/* 4. Hero — Cinematic Lifestyle First */}
      <section ref={heroRef} className="relative h-screen min-h-[850px] flex items-end pb-32 overflow-hidden bg-[#080A0F] hover-zoom-image-container">
        <motion.div style={{ y, opacity }} className="absolute inset-0 z-0">
          <Image 
            src="/images/hero-cinematic.jpg" 
            alt="Cinematic luxury penthouse overlooking city at blue hour" 
            fill 
            sizes="100vw"
            className="object-cover hover-zoom-image" 
            priority
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#080A0F] via-[#080A0F]/40 to-transparent opacity-90" />
          <div className="absolute inset-0 bg-gradient-to-r from-[#080A0F]/80 via-transparent to-transparent opacity-60 pointer-events-none" />
        </motion.div>

        <div className="container mx-auto px-6 md:px-12 relative z-10">
          <div className="max-w-2xl">
            <motion.div 
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 1.2, delay: 0.2, ease: [0.16, 1, 0.3, 1] }}
            >
              <p className="text-white/60 uppercase tracking-[0.3em] text-xs font-semibold mb-8">Your money. Your next chapter.</p>
            </motion.div>
            
            <motion.h1 
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 1.2, delay: 0.4, ease: [0.16, 1, 0.3, 1] }}
              className={`${playfair.className} text-5xl md:text-7xl text-white leading-[1.05] mb-8 font-normal tracking-tight`}
            >
              Build a life that<br />feels like yours.
            </motion.h1>
            
            <motion.p 
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 1.2, delay: 0.6, ease: [0.16, 1, 0.3, 1] }}
              className="text-lg text-white/70 max-w-lg font-light leading-relaxed mb-12"
            >
              Bring your finances into focus, make intentional decisions, and turn your goals into progress you can see.
            </motion.p>
            
            <motion.div 
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 1.2, delay: 0.8, ease: [0.16, 1, 0.3, 1] }}
              className="flex flex-col sm:flex-row gap-6 items-center"
            >
              <Link href="/signup" className="w-full sm:w-auto">
                <Button size="lg" className="w-full sm:w-auto h-14 px-10 rounded-xl hover-lift bg-white text-black hover:bg-white/90 text-sm uppercase tracking-widest font-medium flex items-center justify-center gap-2">
                  <Sparkles className="w-4 h-4 text-primary" />
                  <span>Get Started with FinSpace</span>
                </Button>
              </Link>
              <Link href="#experience" className="w-full sm:w-auto">
                <Button size="lg" variant="ghost" className="w-full sm:w-auto h-14 px-8 rounded-xl text-white hover:bg-white/10 hover:text-white text-sm tracking-wide font-light transition-all link-underline">
                  Explore the experience
                </Button>
              </Link>
            </motion.div>
          </div>
        </div>
      </section>

      {/* 6. Editorial Product Showcase */}
      <section id="experience" className="py-32 bg-background relative z-10 border-b border-border/50">
        <div className="container mx-auto px-6 md:px-12">
          <div className="grid lg:grid-cols-12 gap-16 items-center">
            <FadeIn className="lg:col-span-4 lg:pr-8">
              <span className="text-primary/80 uppercase tracking-[0.2em] text-xs font-semibold mb-6 block">Clarity changes everything</span>
              <h2 className={`${playfair.className} text-4xl md:text-5xl font-normal tracking-tight mb-6`}>Know where<br />you stand.</h2>
              <p className="text-muted-foreground font-light leading-relaxed text-lg mb-8">
                See the bigger picture, understand your spending, and make your next financial decision with greater clarity.
              </p>
              <div className="h-px w-12 bg-foreground/20" />
            </FadeIn>
            
            <FadeIn delay={0.2} className="lg:col-span-8">
              <div className="relative overflow-hidden border border-border/50 bg-secondary/30 p-2 md:p-4 shadow-2xl rounded-2xl hover-lift">
                <div className="relative aspect-[16/10] overflow-hidden bg-background rounded-xl">
                  <Image 
                    src="/dashboard-mockup.jpg" 
                    alt="Finance Tracker Dashboard" 
                    fill
                    sizes="(max-width: 1024px) 100vw, 66vw"
                    className="object-cover object-top opacity-95 transition-opacity duration-700"
                  />
                  {/* Subtle overlay to blend into the cinematic vibe */}
                  <div className="absolute inset-0 bg-gradient-to-t from-background/40 to-transparent pointer-events-none" />
                </div>
              </div>
            </FadeIn>
          </div>
        </div>
      </section>

      {/* 7. Lifestyle-Driven Feature Storytelling */}
      {/* Section A — Understand Your Money */}
      <section id="features" className="py-32 bg-background/50">
        <div className="container mx-auto px-6 md:px-12">
          <div className="grid lg:grid-cols-2 gap-20 items-center">
            <FadeIn className="order-2 lg:order-1 relative">
              <div className="aspect-[4/3] relative border border-border/50 bg-secondary/20 p-8 flex flex-col justify-between overflow-hidden rounded-2xl hover-lift">
                <div className="absolute top-0 right-0 w-64 h-64 bg-primary/5 blur-[100px]" />
                
                <div className="relative z-10 mb-8">
                  <p className="text-xs uppercase tracking-widest text-muted-foreground mb-2">Monthly Analytics</p>
                  <h3 className="text-3xl font-light">$6,450.00</h3>
                </div>

                <div className="relative z-10 flex-1 flex items-end gap-1 h-32">
                  {[30, 45, 25, 60, 40, 75, 50, 90, 55, 80].map((height, i) => (
                    <motion.div 
                      key={i}
                      initial={{ height: 0 }}
                      whileInView={{ height: `${height}%` }}
                      transition={{ duration: 1.2, delay: i * 0.05, ease: [0.16, 1, 0.3, 1] }}
                      viewport={{ once: true }}
                      className="flex-1 bg-primary/40 hover:bg-primary/80 transition-colors cursor-pointer rounded-t-[4px]"
                    />
                  ))}
                </div>
                <div className="relative z-10 mt-8 pt-6 border-t border-border/50 flex justify-between">
                  <div>
                    <p className="text-xs text-muted-foreground mb-1">Top Category</p>
                    <p className="text-sm font-medium">Housing</p>
                  </div>
                  <div className="text-right">
                    <p className="text-xs text-muted-foreground mb-1">Trend</p>
                    <p className="text-sm font-medium text-emerald-500">-4.2%</p>
                  </div>
                </div>
              </div>
            </FadeIn>

            <FadeIn delay={0.2} className="order-1 lg:order-2 max-w-lg">
              <h2 className={`${playfair.className} text-4xl md:text-5xl font-normal tracking-tight mb-6`}>See your money clearly.</h2>
              <p className="text-lg text-muted-foreground font-light leading-relaxed mb-8">
                Communicate clarity and awareness, not financial perfection. Our analytics engine seamlessly categorizes your habits, giving you a precise understanding of your financial reality.
              </p>
              <ul className="space-y-4">
                <li className="flex items-start gap-4">
                  <span className="w-1.5 h-1.5 rounded-full bg-primary mt-2 shrink-0" />
                  <span className="text-foreground/80 font-light">Automatic intelligent categorization</span>
                </li>
                <li className="flex items-start gap-4">
                  <span className="w-1.5 h-1.5 rounded-full bg-primary mt-2 shrink-0" />
                  <span className="text-foreground/80 font-light">Historical spending comparisons</span>
                </li>
              </ul>
            </FadeIn>
          </div>
        </div>
      </section>

      {/* Section B — Make Your Goals Real */}
      <section className="py-32 bg-[#10141D] text-[#F5F5F2]">
        <div className="container mx-auto px-6 md:px-12">
          <div className="grid lg:grid-cols-12 gap-16 items-center">
            <FadeIn className="lg:col-span-5 max-w-lg">
              <h2 className={`${playfair.className} text-4xl md:text-5xl font-normal tracking-tight mb-6 text-white`}>Give your goals a destination.</h2>
              <p className="text-lg text-[#A6ACB8] font-light leading-relaxed mb-10">
                Track your progress toward the objectives that actually matter. Whether it&apos;s a coastal escape or a new foundation, watch your intentions become reality.
              </p>
              <Link href="/signup" className="inline-flex items-center gap-3 text-sm uppercase tracking-widest text-white hover:text-primary transition-colors group link-underline self-start">
                Define your goals <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
              </Link>
            </FadeIn>

            <FadeIn delay={0.2} className="lg:col-span-7 relative">
              <div className="relative aspect-[4/3] w-full overflow-hidden rounded-2xl hover-zoom-image-container">
                <Image 
                  src="/images/goals-cinematic.jpg" 
                  alt="Cinematic coastal view at dusk" 
                  fill 
                  sizes="(max-width: 1024px) 100vw, 58vw"
                  className="object-cover hover-zoom-image" 
                />
                <div className="absolute inset-0 bg-black/30" />
                
                {/* Embedded UI */}
                <motion.div 
                  initial={{ y: 30, opacity: 0 }}
                  whileInView={{ y: 0, opacity: 1 }}
                  transition={{ duration: 1, delay: 0.5 }}
                  viewport={{ once: true }}
                  className="absolute bottom-0 left-0 right-0 md:bottom-8 md:left-8 md:right-8 bg-[#080A0F]/90 backdrop-blur-md border border-white/10 p-6 md:p-8 rounded-t-2xl md:rounded-2xl"
                >
                  <div className="flex justify-between items-end mb-6">
                    <div>
                      <p className="text-xs uppercase tracking-widest text-[#A6ACB8] mb-2">Target</p>
                      <h4 className="font-normal text-xl text-white">Amalfi Coast</h4>
                    </div>
                    <div className="text-right">
                      <span className="font-light text-2xl text-white">$4,200</span>
                      <span className="text-[#A6ACB8] text-sm ml-2">/ $8,000</span>
                    </div>
                  </div>
                  <div className="w-full h-1 bg-white/10 overflow-hidden">
                    <motion.div 
                      initial={{ width: 0 }}
                      whileInView={{ width: "52.5%" }}
                      transition={{ duration: 1.5, delay: 0.8, ease: "easeOut" }}
                      viewport={{ once: true }}
                      className="h-full bg-primary"
                    />
                  </div>
                </motion.div>
              </div>
            </FadeIn>
          </div>
        </div>
      </section>

      {/* Section C & D — Customization & Transactions */}
      <section className="py-32 bg-background border-t border-border/50">
        <div className="container mx-auto px-6 md:px-12">
          <div className="grid md:grid-cols-2 gap-24">
            <FadeIn>
              <div className="space-y-6">
                <h2 className={`${playfair.className} text-3xl md:text-4xl font-normal tracking-tight mb-4`}>A clearer view,<br />built around you.</h2>
                <p className="text-muted-foreground font-light leading-relaxed">
                  Every financial life is unique. Customize your dashboard with the widgets and charts that matter to your specific situation. Discard the noise, keep the signal.
                </p>
              </div>
            </FadeIn>
            
            <FadeIn delay={0.2}>
              <div className="space-y-6">
                <h2 className={`${playfair.className} text-3xl md:text-4xl font-normal tracking-tight mb-4`}>Built around<br />everyday decisions.</h2>
                <p className="text-muted-foreground font-light leading-relaxed">
                  Seamlessly organize transactions and monitor your habits. The platform acts as a quiet companion, bringing structure to your daily financial activity without overwhelming you.
                </p>
              </div>
            </FadeIn>
          </div>
        </div>
      </section>

      {/* 8. Security and Trust — A Dedicated, Elegant Section */}
      <section id="security" className="py-32 bg-[#080A0F] text-[#F5F5F2] border-t border-white/5 relative overflow-hidden">
        {/* Subtle abstract background element */}
        <div className="absolute top-0 right-0 w-full h-full bg-[radial-gradient(ellipse_at_top_right,_var(--tw-gradient-stops))] from-primary/5 via-[#080A0F] to-[#080A0F] pointer-events-none" />
        
        <div className="container mx-auto px-6 md:px-12 relative z-10">
          <div className="max-w-2xl mb-24">
            <FadeIn>
              <span className="text-primary/80 uppercase tracking-[0.2em] text-xs font-semibold mb-6 block">Privacy matters</span>
              <h2 className={`${playfair.className} text-4xl md:text-5xl font-normal tracking-tight mb-6 text-white`}>Your finances are personal.<br />Your trust matters.</h2>
              <p className="text-lg text-[#A6ACB8] font-light leading-relaxed">
                Financial clarity starts with confidence in the tools you use. We believe privacy, responsible data handling, and transparent security practices should be part of the experience.
              </p>
            </FadeIn>
          </div>

          <div className="grid md:grid-cols-3 gap-12 lg:gap-16">
            <FadeIn delay={0.1}>
              <div className="border-t border-white/10 pt-8">
                <Shield className="w-5 h-5 text-primary mb-6" strokeWidth={1.5} />
                <h3 className="text-lg font-normal mb-3 text-white">Privacy by design</h3>
                <p className="text-[#A6ACB8] font-light leading-relaxed text-sm">
                  We handle your personal financial information with restraint and care, prioritizing secure architecture over unnecessary data collection.
                </p>
              </div>
            </FadeIn>
            <FadeIn delay={0.2}>
              <div className="border-t border-white/10 pt-8">
                <Lock className="w-5 h-5 text-primary mb-6" strokeWidth={1.5} />
                <h3 className="text-lg font-normal mb-3 text-white">Protected access</h3>
                <p className="text-[#A6ACB8] font-light leading-relaxed text-sm">
                  Access to your account is safeguarded through modern authentication standards, ensuring only you have visibility into your financial life.
                </p>
              </div>
            </FadeIn>
            <FadeIn delay={0.3}>
              <div className="border-t border-white/10 pt-8">
                <Activity className="w-5 h-5 text-primary mb-6" strokeWidth={1.5} />
                <h3 className="text-lg font-normal mb-3 text-white">Transparency matters</h3>
                <p className="text-[#A6ACB8] font-light leading-relaxed text-sm mb-4">
                  We believe in clear communication about how your information is managed. No hidden policies, no convoluted terms.
                </p>
                <Link href="#" className="text-xs uppercase tracking-widest text-primary hover:text-white transition-colors inline-flex items-center gap-1 link-underline self-start">
                  View Privacy Policy <ArrowUpRight className="w-3 h-3" />
                </Link>
              </div>
            </FadeIn>
          </div>
        </div>
      </section>

      {/* 10. Final Cinematic Call to Action */}
      <section className="relative h-[80vh] min-h-[600px] flex items-center justify-center overflow-hidden bg-[#080A0F] hover-zoom-image-container">
        <div className="absolute inset-0 z-0">
          <Image 
            src="/images/cta-cinematic.jpg" 
            alt="Abstract architecture at night" 
            fill 
            sizes="100vw"
            className="object-cover opacity-60 hover-zoom-image" 
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#080A0F] via-transparent to-[#080A0F]/50" />
        </div>
        
        <div className="container mx-auto px-6 relative z-10">
          <div className="max-w-2xl">
            <FadeIn>
              <h2 className={`${playfair.className} text-5xl md:text-6xl font-normal tracking-tight text-white mb-6 drop-shadow-xl`}>
                The future is yours<br />to shape.
              </h2>
              <p className="text-lg text-white/70 font-light leading-relaxed mb-10 max-w-md">
                Start with a clearer view of your money. Take the next step on your own terms.
              </p>
              <Link href="/signup">
                <Button size="lg" className="h-14 px-10 rounded-xl hover-lift bg-white text-black hover:bg-white/90 text-sm uppercase tracking-widest font-medium">
                  Start your journey
                </Button>
              </Link>
            </FadeIn>
          </div>
        </div>
      </section>

      {/* 14. Footer and Legal Links */}
      <footer className="bg-background pt-24 pb-12 border-t border-border/30">
        <div className="container mx-auto px-6 md:px-12">
          <div className="grid grid-cols-1 md:grid-cols-4 gap-12 lg:gap-20 mb-20">
            <div className="md:col-span-2">
              <div className="mb-6">
                <svg className="h-14 w-auto shrink-0" viewBox="0 0 600 120" fill="none" xmlns="http://www.w3.org/2000/svg">
                  <path d="M60 30L90 60H68V90H52V60H30L60 30Z" fill="var(--color-primary, #5B8CFF)"/>
                  <rect x="30" y="30" width="15" height="15" fill="currentColor"/>
                  <text x="120" y="80" fontFamily="-apple-system, BlinkMacSystemFont, 'Inter', sans-serif" fontWeight="700" fontSize="48" fill="currentColor" letterSpacing="-1.5">FinSpace</text>
                </svg>
              </div>
              <p className="text-muted-foreground text-sm max-w-sm leading-relaxed font-light">
                The premium financial experience designed for clarity, intention, and building the life you want.
              </p>
            </div>
            
            <div>
              <h4 className="font-medium mb-6 text-xs uppercase tracking-widest text-foreground">Platform</h4>
              <ul className="space-y-4 text-sm text-muted-foreground font-light">
                <li><Link href="#experience" className="hover:text-foreground transition-colors link-underline">The Experience</Link></li>
                <li><Link href="#features" className="hover:text-foreground transition-colors link-underline">Philosophy</Link></li>
                <li><Link href="#security" className="hover:text-foreground transition-colors link-underline">Trust</Link></li>
                <li><Link href="/help" className="hover:text-foreground transition-colors link-underline">Help & Support</Link></li>
                <li><Link href="/login" className="hover:text-foreground transition-colors link-underline">Login</Link></li>
              </ul>
            </div>
            
            <div>
              <h4 className="font-medium mb-6 text-xs uppercase tracking-widest text-foreground">Legal</h4>
              <ul className="space-y-4 text-sm text-muted-foreground font-light">
                <li><Link href="/privacy" className="hover:text-foreground transition-colors link-underline">Privacy Policy</Link></li>
                <li><Link href="/terms" className="hover:text-foreground transition-colors link-underline">Terms of Service</Link></li>
              </ul>
            </div>
          </div>
          
          <div className="pt-8 border-t border-border/50 flex flex-col md:flex-row items-center justify-between gap-6 text-xs font-light text-muted-foreground">
            <p>© 2026 FinSpace. All rights reserved.</p>
            <div className="flex gap-8">
              <Link href="#" className="hover:text-foreground transition-colors uppercase tracking-wider link-underline">Twitter</Link>
              <Link href="#" className="hover:text-foreground transition-colors uppercase tracking-wider link-underline">LinkedIn</Link>
            </div>
          </div>
        </div>
      </footer>
    </main>
  );
}
