'use client'

import React from 'react'
import Image from 'next/image'
import Link from 'next/link'
import { Playfair_Display } from 'next/font/google'
import { motion, useReducedMotion } from 'framer-motion'
import { ArrowLeft, Shield } from 'lucide-react'
import { BrandLogo } from '@/components/brand-logo'
import { ThemeToggle } from '@/components/theme-toggle'

const playfair = Playfair_Display({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  display: 'swap',
})

interface AuthSplitLayoutProps {
  imageSrc?: string
  lightImageSrc?: string
  darkImageSrc?: string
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
  lightImageSrc,
  darkImageSrc,
  imageAlt,
  brandKicker,
  brandHeading,
  brandDescription,
  brandPill,
  heading,
  subheading,
  children,
  alternateText,
  alternateLinkText,
  alternateHref,
}: AuthSplitLayoutProps) {
  const reduceMotion = useReducedMotion()
  const isAppShowcase = Boolean(lightImageSrc && darkImageSrc)

  return (
    <div className="min-h-[100dvh] lg:h-[100dvh] w-full flex flex-col lg:flex-row bg-background text-foreground selection:bg-primary/30 selection:text-primary-foreground lg:overflow-hidden">
      {/* Left side — Product Showcase or Photographic Pane */}
      {isAppShowcase ? (
        <div className="relative hidden lg:flex lg:w-1/2 lg:h-full flex-col justify-between overflow-hidden p-10 xl:p-14 border-r border-border bg-secondary/35 dark:bg-card/30 select-none shrink-0">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-24 -left-24 w-[28rem] h-[28rem] rounded-full bg-primary/[0.08] dark:bg-primary/[0.14] blur-[100px]"
          />

          <div className="relative z-10 flex items-center justify-between">
            <BrandLogo className="h-9 w-auto" href="/" />
            {brandPill && (
              <span className="rounded-full border border-border bg-card/80 px-3 py-1 text-[11px] font-medium tracking-widest uppercase text-muted-foreground">
                {brandPill}
              </span>
            )}
          </div>

          <motion.div
            initial={reduceMotion ? false : { opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, ease: [0.16, 1, 0.3, 1] }}
            className="relative z-10 my-auto py-6 space-y-6"
          >
            <div className="space-y-3 max-w-lg">
              <p className="text-primary uppercase tracking-[0.18em] text-xs font-semibold">
                {brandKicker}
              </p>
              <h2
                className={`${playfair.className} text-3xl xl:text-4xl font-normal leading-[1.12] text-foreground tracking-tight`}
              >
                {brandHeading}
              </h2>
              <p className="text-muted-foreground text-sm xl:text-base leading-relaxed">
                {brandDescription}
              </p>
            </div>

            <div className="rounded-2xl border border-border bg-card p-1.5 shadow-[0_24px_60px_-24px_rgba(23,25,30,0.18)] dark:shadow-[0_28px_70px_-24px_rgba(0,0,0,0.85)]">
              <div className="relative aspect-[16/10] w-full overflow-hidden rounded-xl border border-border/60 bg-background">
                <Image
                  src={lightImageSrc!}
                  alt={imageAlt}
                  fill
                  priority
                  sizes="45vw"
                  className="object-cover object-top dark:hidden"
                />
                <Image
                  src={darkImageSrc!}
                  alt={imageAlt}
                  fill
                  priority
                  sizes="45vw"
                  className="object-cover object-top hidden dark:block"
                />
              </div>
            </div>
          </motion.div>

          <div className="relative z-10 flex items-center justify-between gap-4 pt-4 border-t border-border/70 text-xs text-muted-foreground">
            <span className="inline-flex items-center gap-1.5">
              <Shield className="w-3.5 h-3.5 text-primary" />
              Row-Level Security &amp; Tenant Isolation
            </span>
            <span>Portable CSV &amp; JSON Exports</span>
          </div>
        </div>
      ) : (
        <div className="relative hidden lg:flex lg:w-1/2 lg:h-full flex-col justify-between overflow-hidden p-12 xl:p-16 text-white hover-zoom-image-container select-none shrink-0">
          {imageSrc && (
            <Image
              src={imageSrc}
              alt={imageAlt}
              fill
              priority
              className="object-cover hover-zoom-image"
              sizes="50vw"
            />
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-[#080A0F] via-[#080A0F]/55 to-black/35 opacity-95 pointer-events-none" />
          <div className="absolute inset-0 bg-gradient-to-r from-[#080A0F]/60 via-transparent to-[#080A0F]/40 pointer-events-none" />
          <div className="absolute -bottom-24 -left-24 w-96 h-96 bg-primary/15 rounded-full blur-3xl pointer-events-none" />

          <div className="relative z-10 flex items-center justify-between">
            <BrandLogo variant="white" className="h-10 w-auto" href="/" />
            {brandPill && (
              <span className="rounded-full border border-white/15 bg-white/5 backdrop-blur-md px-3.5 py-1 text-[11px] font-mono tracking-widest uppercase text-white/90">
                {brandPill}
              </span>
            )}
          </div>

          <div className="relative z-10 mt-auto pt-24 max-w-xl">
            <motion.div
              initial={reduceMotion ? false : { opacity: 0, y: 15 }}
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
                Row-Level Security &amp; Tenant Isolation
              </span>
            </div>
          </div>
        </div>
      )}

      {/* Right side — Authentication Form Area */}
      <main className="w-full lg:w-1/2 lg:h-full flex flex-col justify-between p-6 sm:p-10 md:p-12 lg:p-14 xl:p-16 relative overflow-y-auto">
        <div className="flex items-center justify-between w-full max-w-md mx-auto mb-6 shrink-0">
          <Link
            href="/"
            className="inline-flex items-center gap-2 text-xs font-medium text-muted-foreground hover:text-foreground transition-colors group min-h-11"
          >
            <ArrowLeft className="w-3.5 h-3.5 transition-transform group-hover:-translate-x-0.5" />
            <span>Back to FinSpace</span>
          </Link>
          <ThemeToggle className="text-foreground hover:bg-accent" />
        </div>

        <motion.div
          initial={reduceMotion ? false : { opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
          className="w-full max-w-md mx-auto my-auto shrink-0 py-2"
        >
          <div className="mb-7 lg:hidden">
            <BrandLogo className="h-9 w-auto" href="/" />
          </div>

          <div className="mb-7">
            <h1
              className={`${playfair.className} text-3xl sm:text-4xl font-normal tracking-tight text-foreground`}
            >
              {heading}
            </h1>
            <p className="text-sm sm:text-base text-muted-foreground mt-2">
              {subheading}
            </p>
          </div>

          {children}

          <p className="mt-7 text-center text-sm text-muted-foreground">
            {alternateText}{' '}
            <Link
              href={alternateHref}
              className="font-medium text-primary hover:underline transition-colors max-lg:min-h-[44px] max-lg:inline-flex max-lg:items-center"
            >
              {alternateLinkText}
            </Link>
          </p>
        </motion.div>

        <div className="w-full max-w-md mx-auto mt-8 pt-5 border-t border-border/60 text-xs text-muted-foreground flex items-center justify-between shrink-0">
          <span>FinSpace © 2026</span>
          <div className="flex items-center gap-4">
            <Link href="/privacy" className="hover:text-foreground transition-colors max-lg:min-h-[44px] max-lg:inline-flex max-lg:items-center max-lg:px-1">
              Privacy
            </Link>
            <Link href="/terms" className="hover:text-foreground transition-colors max-lg:min-h-[44px] max-lg:inline-flex max-lg:items-center max-lg:px-1">
              Terms
            </Link>
          </div>
        </div>
      </main>
    </div>
  )
}
