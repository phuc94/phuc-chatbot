import { redirect } from 'next/navigation'
import { LoginForm } from '@/components/login-form'
import { hasSession } from '@/server/session'

export const metadata = { title: 'Sign in' }

export default async function LoginPage() {
  if (await hasSession()) redirect('/')
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-sm flex-col justify-center px-6 pb-[15vh]">
      <h1 className="mb-6 text-2xl font-semibold">Sign in</h1>
      <LoginForm />
    </main>
  )
}
