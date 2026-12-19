import { redirect } from 'next/navigation'
import { BasaltConsole } from '@/components/basalt/basalt-console'
import { hasSession } from '@/server/session'

export const metadata = { title: 'Basalt console' }

export default async function BasaltPage() {
  if (!(await hasSession())) redirect('/login')
  return <BasaltConsole />
}
