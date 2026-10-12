import Link from "next/link";
import Image from "next/image";
import { buttonVariants } from "@/components/ui/button";
import { ArrowLeft } from "lucide-react";
import { cn } from "cn";
import { ThemeToggle } from "@/components/theme-toggle";

export default function NotFound() {
  return (
    <div className="min-h-screen flex flex-col items-center justify-center bg-background p-4 text-center relative">
      <div className="absolute top-6 right-6">
        <ThemeToggle />
      </div>
      <div className="w-16 h-16 rounded-2xl bg-primary/10 border border-primary/20 flex items-center justify-center mb-8 relative">
        <div className="absolute inset-0 bg-primary/20 blur-xl rounded-full" />
        <Image src="/brand/icon.svg" alt="FinSpace Logo" width={32} height={32} className="relative z-10" />
      </div>
      <h1 className="text-4xl md:text-5xl font-medium tracking-tight mb-4">Page not found</h1>
      <p className="text-muted-foreground text-lg mb-8 max-w-md mx-auto">
        We couldn&apos;t find the page you were looking for. It might have been moved or doesn&apos;t exist.
      </p>
      <Link href="/dashboard" className={cn(buttonVariants({ variant: "default" }), "rounded-xl px-6 h-11 hover-lift")}>
        <ArrowLeft className="w-4 h-4 mr-2" />
        Back to Dashboard
      </Link>
    </div>
  );
}
