'use client'

import React from 'react'
import Image from 'next/image'
import Link from 'next/link'
import { Playfair_Display } from 'next/font/google'
import { motion } from 'framer-motion'
import { ArrowLeft, Shield } from 'lucide-react'
import { BrandLogo } from '@/components/brand-logo'
import { ThemeToggle } from '@/components/theme-toggle'

const playfair = Playfair_Display({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  display: 'swap',
})

interface AuthSplitLayoutProps {
  imageSrc: string
  imageAlt: string
  brandKicker: string
  brandHeading: string
  brandDescription: string
  brandPill?: string
  heading: string
  subheading: string
  children: React.ReactNode
  alternateText: string
  alternateLinkText: string
  alternateHref: string
}

export function AuthSplitLayout({
  imageSrc,
  imageAlt,
  brandKicker,
  brandHeading,
  brandDescription,
  brandPill = 'FINSPACE PRIVATE',
  heading,
  subheading,
  children,
  alternateText,
  alternateLinkText,
  alternateHref,
}: AuthSplitLayoutProps) {
  return (
    <div className="min-h-screen lg:h-screen w-full flex flex-col lg:flex-row bg-background text-foreground selection:bg-primary/30 selection:text-primary-foreground lg:overflow-hidden">
      {/* Left side — Cinematic Brand Experience */}
      <div className="relative hidden lg:flex lg:w-1/2 lg:h-full flex-col justify-between overflow-hidden p-12 xl:p-16 text-white hover-zoom-image-container select-none shrink-0">
        <Image
          src={imageSrc}
          alt={imageAlt}
          fill
          priority
          className="object-cover hover-zoom-image"
          sizes="50vw"
        />
        {/* Subtle multi-layer cinematic gradient overlays */}
        <div className="absolute inset-0 bg-gradient-to-t from-[#080A0F] via-[#080A0F]/55 to-black/35 opacity-95 pointer-events-none" />
        <div className="absolute inset-0 bg-gradient-to-r from-[#080A0F]/60 via-transparent to-[#080A0F]/40 pointer-events-none" />
        <div className="absolute -bottom-24 -left-24 w-96 h-96 bg-primary/15 rounded-full blur-3xl pointer-events-none" />

        {/* Top Header of Left Pane */}
        <div className="relative z-10 flex items-center justify-between">
          <BrandLogo variant="white" className="h-10 w-auto" href="/" />
          <span className="rounded-full border border-white/15 bg-white/5 backdrop-blur-md px-3.5 py-1 text-[11px] font-mono tracking-widest uppercase text-white/90">
            {brandPill}
          </span>
        </div>

        {/* Bottom Editorial Content */}
        <div className="relative z-10 mt-auto pt-24 max-w-xl">
          <motion.div
            initial={{ opacity: 0, y: 15 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.8, delay: 0.2, ease: [0.16, 1, 0.3, 1] }}
          >
            <span className="text-primary/90 uppercase tracking-[0.25em] text-xs font-semibold mb-3 block">
              {brandKicker}
            </span>
            <h2
              className={`${playfair.className} text-4xl xl:text-5xl font-normal leading-[1.12] text-white tracking-tight mb-4`}
            >
              {brandHeading}
            </h2>
            <p className="text-white/70 text-base font-light leading-relaxed max-w-lg mb-8">
              {brandDescription}
            </p>
          </motion.div>

          <div className="flex items-center gap-4 pt-4 border-t border-white/10 text-xs text-white/60">
            <span className="inline-flex items-center gap-1.5">
              <Shield className="w-3.5 h-3.5 text-primary" />
              256-bit AES Bank-Grade Security
            </span>
            <span>•</span>
            <span>Verified Privacy & Zero-Knowledge Architecture</span>
          </div>
        </div>
      </div>

      {/* Right side — Authentication Form Area */}
      <main className="w-full lg:w-1/2 lg:h-full flex flex-col justify-between p-6 sm:p-10 md:p-14 lg:p-16 xl:p-20 relative overflow-y-auto">
        {/* Top Nav / Controls */}
        <div className="flex items-center justify-between w-full max-w-md mx-auto mb-6 lg:mb-8 shrink-0">
          <Link
            href="/"
            className="inline-flex items-center gap-2 text-xs font-medium text-muted-foreground hover:text-foreground transition-colors group"
          >
            <ArrowLeft className="w-3.5 h-3.5 transition-transform group-hover:-translate-x-0.5" />
            <span>Back to FinSpace</span>
          </Link>
          <div className="flex items-center gap-2">
            <ThemeToggle />
          </div>
        </div>

        {/* Main Form Content */}
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, ease: [0.16, 1, 0.3, 1] }}
          className="w-full max-w-md mx-auto my-auto shrink-0 py-4"
        >
          {/* Logo at top of form area */}
          <div className="mb-8">
            <BrandLogo className="h-9 w-auto" href="/" />
          </div>

          {/* Heading & Subheading */}
          <div className="mb-8">
            <h1
              className={`${playfair.className} text-3xl sm:text-4xl font-normal tracking-tight text-foreground`}
            >
              {heading}
            </h1>
            <p className="text-sm sm:text-base text-muted-foreground mt-2 font-light">
              {subheading}
            </p>
          </div>

          {/* Form Slot */}
          {children}

          {/* Alternative Link */}
          <p className="mt-8 text-center text-sm text-muted-foreground">
            {alternateText}{' '}
            <Link
              href={alternateHref}
              className="font-medium text-primary hover:text-primary/80 transition-colors link-underline"
            >
              {alternateLinkText}
            </Link>
          </p>
        </motion.div>

        {/* Discreet Bottom Footer */}
        <div className="w-full max-w-md mx-auto mt-8 pt-6 border-t border-border/40 text-center text-xs text-muted-foreground/60 flex items-center justify-between shrink-0">
          <span>FinSpace © {new Date().getFullYear()}</span>
          <span className="flex items-center gap-1.5">
            <Shield className="w-3 h-3 text-primary/70" />
            SSL Encrypted
          </span>
        </div>
      </main>
    </div>
  )
}
