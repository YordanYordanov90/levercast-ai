'use client'

import { useRouter, useSearchParams } from 'next/navigation'
import { useEffect, useRef, useState, useTransition } from 'react'
import { toast } from 'sonner'

import { disconnectIntegration } from '@/actions/integrations'
import { PlatformIcon } from '@/components/platform/PlatformIcon'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import type { IntegrationUiStatus } from '@/types/integrations'

const ERROR_MESSAGES: Record<string, string> = {
  twitter_unavailable: 'Could not start the X connection. Please try again later.',
  twitter_config: 'X connection is unavailable. Try again later or contact support.',
  twitter_denied: 'Twitter / X authorization was canceled or denied.',
  twitter_state_mismatch: 'Session expired. Try connecting again.',
  twitter_token_exchange: 'Could not complete sign-in with Twitter / X.',
  twitter_userinfo: 'Could not load your Twitter / X profile.',
  twitter_encrypt: 'Could not save your connection securely. Contact support.',
  twitter_db: 'Could not save your connection. Try again.',
  twitter_invalid_callback: 'Invalid response from Twitter / X.',
  twitter_missing_params: 'Missing parameters from Twitter / X.',
  twitter_unauthorized: 'Please sign in and try again.',
  twitter_rate_limit: 'Too many connect attempts. Wait a few minutes and try again.',
}

export interface TwitterConnectProps {
  status: IntegrationUiStatus
  displayName?: string
}

export function TwitterConnect({ status, displayName }: TwitterConnectProps) {
  const router = useRouter()
  const searchParams = useSearchParams()
  const [pending, startTransition] = useTransition()
  const [disconnecting, setDisconnecting] = useState(false)
  const notifiedRef = useRef(false)

  useEffect(() => {
    if (notifiedRef.current) return
    const connected = searchParams.get('connected')
    const err = searchParams.get('error')

    if (connected === 'twitter') {
      notifiedRef.current = true
      toast.success('Twitter / X connected successfully.')
      router.replace('/settings', { scroll: false })
      return
    }

    if (err?.startsWith('twitter_')) {
      notifiedRef.current = true
      toast.error(ERROR_MESSAGES[err] ?? 'Something went wrong connecting Twitter / X.')
      router.replace('/settings', { scroll: false })
    }
  }, [searchParams, router])

  async function onDisconnect() {
    setDisconnecting(true)
    const result = await disconnectIntegration('twitter')
      .catch(() => ({ success: false as const, error: 'Could not disconnect. Try again.' }))
      .finally(() => setDisconnecting(false))
    if (!result.success) {
      toast.error(result.error)
      return
    }
    toast.success('Twitter / X disconnected.')
    startTransition(() => {
      router.refresh()
    })
  }

  const subtitle =
    status === 'connected' && displayName
      ? `Connected as ${displayName}`
      : status === 'connected'
        ? 'Connected'
        : status === 'error'
          ? 'Connection error — reconnect or disconnect.'
          : 'Not connected'

  return (
    <div role="group" aria-label="X" className="flex flex-wrap items-center justify-between gap-3 py-5">
      <div className="flex items-center gap-3 min-w-0">
        <PlatformIcon platform="twitter" className="size-7 shrink-0" />
        <div className="min-w-0">
          <p className="font-medium">X</p>
          <p
            className={cn(
              'text-sm text-muted-foreground [overflow-wrap:anywhere]',
              status === 'error' && 'text-destructive',
            )}
          >
            {subtitle}
          </p>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2 shrink-0">
        {status === 'connected' ? (
          <Button
            type="button"
            variant="outline"
            disabled={disconnecting || pending}
            onClick={() => void onDisconnect()}
          >
            {disconnecting ? 'Disconnecting…' : 'Disconnect'}
          </Button>
        ) : status === 'error' ? (
          <>
            <Button variant="outline" asChild>
              <a href="/api/auth/twitter">Reconnect</a>
            </Button>
            <Button
              type="button"
              variant="ghost"
              className="text-muted-foreground"
              disabled={disconnecting || pending}
              onClick={() => void onDisconnect()}
            >
              Clear
            </Button>
          </>
        ) : (
          <Button variant="outline" asChild>
            <a href="/api/auth/twitter">Connect</a>
          </Button>
        )}
      </div>
    </div>
  )
}
