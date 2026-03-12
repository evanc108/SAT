import { SignUp } from '@clerk/nextjs'

export default function SignUpPage() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-50">
      <div className="flex flex-col items-center gap-6">
        <div className="text-center">
          <h1 className="text-2xl font-semibold text-slate-900">SAT Practice Portal</h1>
          <p className="mt-1 text-sm text-slate-500">Create an account to get started</p>
        </div>
        <SignUp />
      </div>
    </div>
  )
}
