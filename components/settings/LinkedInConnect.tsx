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
  linkedin_unavailable: 'Could not start the LinkedIn connection. Please try again later.',
  linkedin_config: 'LinkedIn connection is unavailable. Try again later or contact support.',
  linkedin_denied: 'LinkedIn authorization was canceled or denied.',
  linkedin_state_mismatch: 'Session expired. Try connecting again.',
  linkedin_token_exchange: 'Could not complete sign-in with LinkedIn.',
  linkedin_userinfo: 'Could not load your LinkedIn profile.',
  linkedin_encrypt: 'Could not save your connection securely. Contact support.',
  linkedin_db: 'Could not save your connection. Try again.',
  linkedin_invalid_callback: 'Invalid response from LinkedIn.',
  linkedin_missing_params: 'Missing parameters from LinkedIn.',
  linkedin_unauthorized: 'Please sign in and try again.',
  linkedin_rate_limit: 'Too many connect attempts. Wait a few minutes and try again.',
}

export interface LinkedInConnectProps {
  status: IntegrationUiStatus
  displayName?: string
}

export function LinkedInConnect({ status, displayName }: LinkedInConnectProps) {
  const router = useRouter()
  const searchParams = useSearchParams()
  const [pending, startTransition] = useTransition()
  const [disconnecting, setDisconnecting] = useState(false)
  const notifiedRef = useRef(false)

  useEffect(() => {
    if (notifiedRef.current) return
    const connected = searchParams.get('connected')
    const err = searchParams.get('error')

    if (connected === 'linkedin') {
      notifiedRef.current = true
      toast.success('LinkedIn connected successfully.')
      router.replace('/settings', { scroll: false })
      return
    }

    if (err?.startsWith('linkedin_')) {
      notifiedRef.current = true
      toast.error(ERROR_MESSAGES[err] ?? 'Something went wrong connecting LinkedIn.')
      router.replace('/settings', { scroll: false })
    }
  }, [searchParams, router])

  async function onDisconnect() {
    setDisconnecting(true)
    const result = await disconnectIntegration('linkedin')
      .catch(() => ({ success: false as const, error: 'Could not disconnect. Try again.' }))
      .finally(() => setDisconnecting(false))
    if (!result.success) {
      toast.error(result.error)
      return
    }
    toast.success('LinkedIn disconnected.')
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
    <div
      role="group"
      aria-label="LinkedIn"
      className="flex flex-wrap items-center justify-between gap-3 py-5"
    >
      <div className="flex items-center gap-3 min-w-0">
        <PlatformIcon platform="linkedin" className="size-7 shrink-0" />
        <div className="min-w-0">
          <p className="font-medium">LinkedIn</p>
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
              <a href="/api/auth/linkedin">Reconnect</a>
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
            <a href="/api/auth/linkedin">Connect</a>
          </Button>
        )}
      </div>
    </div>
  )
}
