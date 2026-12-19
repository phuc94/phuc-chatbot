import { redirect } from 'next/navigation'
import { ChatApp } from '@/components/chat-app'
import { isThreadId } from '@phuc/shared/ids'
import { hasSession } from '@/server/session'

export default async function Home({ searchParams }: PageProps<'/'>) {
  if (!(await hasSession())) redirect('/login')
  const { chat } = await searchParams
  return <ChatApp initialThreadId={isThreadId(chat) ? chat : null} />
}
