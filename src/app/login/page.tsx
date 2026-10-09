import { login, signup } from './actions'
import { buttonVariants } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Wallet } from "lucide-react"

export const instant = false;

export default async function LoginPage(props: {
  searchParams: Promise<{ error?: string }>
}) {
  const searchParams = await props.searchParams;
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-background px-4">
      <div className="w-full max-w-sm space-y-8 bg-card p-8 border border-border rounded-2xl shadow-sm">
        <div className="flex flex-col items-center space-y-2">
          <div className="w-12 h-12 rounded-full bg-primary flex items-center justify-center shadow-[0_0_15px_rgba(37,99,255,0.4)] mb-4">
            <Wallet className="w-6 h-6 text-white" />
          </div>
          <h1 className="text-2xl font-semibold tracking-tight">Welcome to FinSpace</h1>
          <p className="text-sm text-muted-foreground">Enter your email to sign in or create an account</p>
        </div>

        <form action={login} className="space-y-4 flex flex-col">
          <div className="space-y-2">
            <Input id="email" name="email" type="email" placeholder="Email" required />
          </div>
          <div className="space-y-2">
            <Input id="password" name="password" type="password" placeholder="Password" required />
          </div>
          
          {searchParams?.error && (
            <div className="text-sm text-rose-500 font-medium">{searchParams.error}</div>
          )}

          <div className="flex flex-col gap-3 pt-4">
            <button type="submit" formAction={login} className={buttonVariants({ variant: "default", className: "w-full shadow-md bg-primary text-primary-foreground" })}>
              Sign In
            </button>
            <button type="submit" formAction={signup} className={buttonVariants({ variant: "outline", className: "w-full border-border" })}>
              Sign Up
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
