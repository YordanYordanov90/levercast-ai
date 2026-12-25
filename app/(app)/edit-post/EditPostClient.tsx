'use client'

import Image from 'next/image'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { Button } from '@/components/ui/button'
import { LinkedInPreview } from '@/components/previews/LinkedInPreview'
import { TwitterPreview } from '@/components/previews/TwitterPreview'
import { PlatformToggle, PlatformId } from '@/components/platform/PlatformToggle'
import { SaveStatusIndicator, SaveStatus } from '@/components/editor/SaveStatusIndicator'
import { ImageUpload } from '@/components/editor/ImageUpload'
import { fetchJson, fetchJsonWithMeta, ApiError, type ListMeta } from '@/lib/api/fetch-json'
import { LINKEDIN_TEXT_MAX, NEW_PROMPT_MAX, TWITTER_TEXT_MAX } from '@/lib/platforms/text-limits'
import { templatePromptForGeneration } from '@/lib/templates/form'
import { uploadPostImageViaR2 } from '@/lib/api/upload-post-image'
import { publishToastMessage } from '@/lib/posts/publish-messages'
import {
  parsePublishResponse,
  publicationFromResults,
  type PostPublication,
} from '@/lib/validations/publish-response'
import type { Post } from '@/types/post'
import type { Template } from '@/types/template'
import { EditorSkeleton } from '@/components/loaders/EditorSkeleton'
import { Loader2, Sparkles, Save, Send } from 'lucide-react'
import { toast } from 'sonner'

interface ImageFile {
  id: string
  file: File
  url: string
  name: string
}

interface SavedBaseline {
  imageUrl?: string | null
  title: string
  content: string
  linkedin: string
  twitter: string
}

function buildPayload(args: {
  title: string
  content: string
  linkedin: string
  twitter: string
  serverImageUrl: string | null
}) {
  const rawContent =
    args.content.trim() || args.title.trim() || 'Untitled draft'

  const formatted: { linkedin?: string; twitter?: string } = {}
  if (args.linkedin.trim()) formatted.linkedin = args.linkedin
  if (args.twitter.trim()) formatted.twitter = args.twitter

  return {
    title: args.title.trim() || null,
    rawContent,
    formattedContent: formatted,
    imageUrl: args.serverImageUrl,
  }
}

function platformLabel(platform: PlatformId) {
  return platform === 'linkedin' ? 'LinkedIn' : 'Twitter / X'
}

function deliveryOutcomeLabel(
  outcome: NonNullable<Post['publication']>['destinations'][number]['outcome'],
) {
  switch (outcome) {
    case 'confirmed':
      return 'Confirmed'
    case 'failed':
      return 'Failed'
    case 'in_progress':
      return 'In progress'
    case 'uncertain':
      return 'Uncertain — verify on the network'
    case 'unknown':
      return 'Legacy receipt (no per-attempt detail)'
    default:
      return outcome
  }
}

function textLimit(platform: PlatformId) {
  return platform === 'linkedin' ? LINKEDIN_TEXT_MAX : TWITTER_TEXT_MAX
}

function sameDraft(a: SavedBaseline, b: SavedBaseline) {
  return (
    a.title === b.title &&
    a.content === b.content &&
    a.linkedin === b.linkedin &&
    a.twitter === b.twitter
  )
}

function selectedAccounts(platforms: { linkedin: boolean; twitter: boolean }): PlatformId[] {
  const accounts: PlatformId[] = []
  if (platforms.linkedin) accounts.push('linkedin')
  if (platforms.twitter) accounts.push('twitter')
  return accounts
}

function sameAccounts(a: PlatformId[], b: PlatformId[]) {
  return a.length === b.length && a.every((id, index) => id === b[index])
}

function resolvedDestinationText(fields: SavedBaseline, platform: PlatformId) {
  const specific = platform === 'linkedin' ? fields.linkedin : fields.twitter
  return specific.trim() || fields.content.trim()
}

export interface EditPostClientProps {
  linkedinConnected: boolean
  linkedinDisplayName?: string
  twitterConnected: boolean
  twitterDisplayName?: string
  viewerDisplayName: string
  viewerHandle?: string
  viewerAvatarUrl?: string
}

export function EditPostClient({
  linkedinConnected,
  linkedinDisplayName,
  twitterConnected,
  twitterDisplayName,
  viewerDisplayName,
  viewerHandle,
  viewerAvatarUrl,
}: EditPostClientProps) {
  const router = useRouter()
  const searchParams = useSearchParams()
  const postIdParam = searchParams.get('id')
  const templateIdParam = searchParams.get('template')

  const [actionInFlight, setActionInFlight] = useState<null | 'save'>(null)

  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)

  const [title, setTitle] = useState('')
  const [content, setContent] = useState('')
  const [linkedinContent, setLinkedinContent] = useState('')
  const [twitterContent, setTwitterContent] = useState('')
  const [images, setImages] = useState<ImageFile[]>([])
  const [serverImageUrl, setServerImageUrl] = useState<string | null>(null)
  const [currentPostId, setCurrentPostId] = useState<string | null>(null)

  const [selectedPlatforms, setSelectedPlatforms] = useState({
    linkedin: linkedinConnected,
    twitter: twitterConnected,
  })

  const [saveStatus, setSaveStatus] = useState<SaveStatus>('idle')
  const [lastSaved, setLastSaved] = useState<Date | undefined>(undefined)
  const [savedBaseline, setSavedBaseline] = useState<SavedBaseline>({
    title: '',
    content: '',
    linkedin: '',
    twitter: '',
  })

  const epochRef = useRef(0)
  const revisionRef = useRef(0)
  const skipLoadIdRef = useRef<string | null>(null)
  const postIdRef = useRef<string | null>(postIdParam)
  const fieldsRef = useRef({
    title: '',
    content: '',
    linkedin: '',
    twitter: '',
  })
  const imagesRef = useRef<ImageFile[]>([])
  const serverImageRef = useRef<string | null>(null)
  const tailRef = useRef<Promise<void>>(Promise.resolve())
  const [saveError, setSaveError] = useState<string | null>(null)
  const [publishPreview, setPublishPreview] = useState<null | {
    destinations: { id: PlatformId; label: string; text: string }[]
    imageOmitted: boolean
  }>(null)
  const publishingRef = useRef(false)
  const publicationRequestIdRef = useRef<string | null>(null)
  const [publication, setPublication] = useState<PostPublication | null>(null)
  const [publishing, setPublishing] = useState(false)
  const mountedRef = useRef(true)
  const platformsRef = useRef(selectedPlatforms)
  platformsRef.current = selectedPlatforms
  const [templateMeta, setTemplateMeta] = useState<ListMeta | null>(null)
  const prevLinkedinConnectedRef = useRef(linkedinConnected)
  const prevTwitterConnectedRef = useRef(twitterConnected)

  const [formattingTemplates, setFormattingTemplates] = useState<Template[]>([])
  const [selectedFormattingTemplateId, setSelectedFormattingTemplateId] = useState('')
  const [aiGenerating, setAiGenerating] = useState(false)

  fieldsRef.current = {
    title,
    content,
    linkedin: linkedinContent,
    twitter: twitterContent,
  }
  imagesRef.current = images
  serverImageRef.current = serverImageUrl
  postIdRef.current = currentPostId

  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
      publishingRef.current = false
    }
  }, [])

  useEffect(() => {
    return () => {
      images.forEach((img) => URL.revokeObjectURL(img.url))
    }
  }, [images])

  useEffect(() => {
    let cancelled = false
    if (postIdParam && skipLoadIdRef.current === postIdParam) {
      skipLoadIdRef.current = null
      postIdRef.current = postIdParam
      setCurrentPostId(postIdParam)
      setLoading(false)
      return
    }

    epochRef.current += 1
    revisionRef.current = 0
    setLoadError(null)
    setLoading(true)
    setCurrentPostId(postIdParam)
    postIdRef.current = postIdParam
    setImages([])
    setServerImageUrl(null)
    setPublication(null)
    publicationRequestIdRef.current = null

    async function load() {
      if (!postIdParam && !templateIdParam) {
        setTitle('')
        setContent('')
        setLinkedinContent('')
        setTwitterContent('')
        setSavedBaseline({ title: '', content: '', linkedin: '', twitter: '' })
        setSaveStatus('idle')
        setLastSaved(undefined)
        if (!cancelled) setLoading(false)
        return
      }

      try {
        if (postIdParam) {
          const data = await fetchJson<Post>(`/api/posts/${postIdParam}`)
          if (cancelled) return
          setTitle(data.title)
          setContent(data.content)
          setLinkedinContent(
            data.platforms.find((p) => p.name === 'linkedin')?.content ?? '',
          )
          setTwitterContent(
            data.platforms.find((p) => p.name === 'twitter')?.content ?? '',
          )
          setServerImageUrl(data.imageUrl ?? null)
          setSavedBaseline({
            imageUrl: data.imageUrl,
            title: data.title,
            content: data.content,
            linkedin:
              data.platforms.find((p) => p.name === 'linkedin')?.content ?? '',
            twitter:
              data.platforms.find((p) => p.name === 'twitter')?.content ?? '',
          })
          setSaveStatus('saved')
          setLastSaved(new Date())
          if (data.publication) {
            setPublication(data.publication)
            if (data.publication.publicationRequestId) {
              publicationRequestIdRef.current = data.publication.publicationRequestId
            }
          }
        } else if (templateIdParam) {
          const data = await fetchJson<{ content: string }>(
            `/api/templates/${templateIdParam}`,
          )
          if (cancelled) return
          setTitle('')
          setContent(data.content)
          setLinkedinContent('')
          setTwitterContent('')
          setSavedBaseline({
            title: '',
            content: data.content,
            linkedin: '',
            twitter: '',
          })
          setSaveStatus('idle')
          setLastSaved(undefined)
        }
      } catch (e) {
        if (!cancelled) {
          setLoadError(e instanceof Error ? e.message : 'Failed to load')
          toast.error(e instanceof Error ? e.message : 'Failed to load')
        }
      } finally {
        if (!cancelled) setLoading(false)
      }
    }

    void load()
    return () => {
      cancelled = true
    }
  }, [postIdParam, templateIdParam])

  useEffect(() => {
    let cancelled = false
    void (async () => {
      try {
        const page = await fetchJsonWithMeta<Template[]>(
          '/api/templates?limit=100&offset=0',
        )
        if (cancelled) return
        setFormattingTemplates(page.data)
        setTemplateMeta(page.meta ?? null)
      } catch {
        if (!cancelled) setFormattingTemplates([])
      }
    })()
    return () => {
      cancelled = true
    }
  }, [])

  useEffect(() => {
    if (!templateIdParam || formattingTemplates.length === 0) return
    const exists = formattingTemplates.some((t) => t.id === templateIdParam)
    if (exists) setSelectedFormattingTemplateId(templateIdParam)
  }, [templateIdParam, formattingTemplates])

  useEffect(() => {
    const prev = prevLinkedinConnectedRef.current
    if (!prev && linkedinConnected) {
      setSelectedPlatforms((p) => ({ ...p, linkedin: true }))
    }
    if (prev && !linkedinConnected) {
      setSelectedPlatforms((p) => ({ ...p, linkedin: false }))
    }
    prevLinkedinConnectedRef.current = linkedinConnected
  }, [linkedinConnected])

  useEffect(() => {
    const prev = prevTwitterConnectedRef.current
    if (!prev && twitterConnected) {
      setSelectedPlatforms((p) => ({ ...p, twitter: true }))
    }
    if (prev && !twitterConnected) {
      setSelectedPlatforms((p) => ({ ...p, twitter: false }))
    }
    prevTwitterConnectedRef.current = twitterConnected
  }, [twitterConnected])

  const isDirty = useMemo(
    () =>
      title !== savedBaseline.title ||
      content !== savedBaseline.content ||
      linkedinContent !== savedBaseline.linkedin ||
      twitterContent !== savedBaseline.twitter ||
      serverImageUrl !== (savedBaseline.imageUrl ?? null) ||
      images.length > 0,
    [title, content, linkedinContent, twitterContent, images, serverImageUrl, savedBaseline],
  )

  const indicatorStatus: SaveStatus = useMemo(() => {
    if (saveStatus === 'error') return 'error'
    if (saveStatus === 'saving') return 'saving'
    if (!isDirty) {
      return saveStatus === 'saved' ? 'saved' : 'idle'
    }
    return 'unsaved'
  }, [saveStatus, isDirty])

  const noteEdit = () => {
    revisionRef.current += 1
    setPublishPreview(null)
    setSaveStatus((status) => (status === 'error' ? 'unsaved' : status))
  }

  const executeSave = useCallback(
    async (quiet: boolean): Promise<Post | null> => {
      const epoch = epochRef.current
      const revision = revisionRef.current
      const snapshot = { ...fieldsRef.current }
      const imageSnapshot = imagesRef.current[0] ?? null
      const idAtStart = postIdRef.current
      setSaveStatus('saving')
      setSaveError(null)
      try {
        const originalImageUrl = serverImageRef.current
        let resolvedImageUrl = originalImageUrl
        if (imageSnapshot?.file) {
          resolvedImageUrl = await uploadPostImageViaR2(imageSnapshot.file)
        }
        if (epochRef.current !== epoch) return null

        const body = buildPayload({
          ...snapshot,
          serverImageUrl: resolvedImageUrl,
        })

        const result = idAtStart
          ? await fetchJson<Post>(`/api/posts/${idAtStart}`, {
              method: 'PATCH',
              body: JSON.stringify(body),
            })
          : await fetchJson<Post>('/api/posts', {
              method: 'POST',
              body: JSON.stringify(body),
            })

        if (epochRef.current !== epoch) return null

        postIdRef.current = result.id
        setCurrentPostId(result.id)
        if (!postIdParam && result.id) {
          skipLoadIdRef.current = result.id
          router.replace(`/edit-post?id=${result.id}`, { scroll: false })
        }

        const imageUnchanged = serverImageRef.current === originalImageUrl &&
          (imagesRef.current[0]?.id ?? null) === (imageSnapshot?.id ?? null)
        if (imageUnchanged) {
          for (const img of imagesRef.current) URL.revokeObjectURL(img.url)
          imagesRef.current = []
          setImages([])
          serverImageRef.current = result.imageUrl ?? null
          setServerImageUrl(result.imageUrl ?? null)
        }

        const textUnchanged = revisionRef.current === revision
        if (textUnchanged) {
          const next = {
            title: result.title,
            content: result.content,
            linkedin: result.platforms.find((p) => p.name === 'linkedin')?.content ?? '',
            twitter: result.platforms.find((p) => p.name === 'twitter')?.content ?? '',
          }
          fieldsRef.current = next
          setTitle(next.title)
          setContent(next.content)
          setLinkedinContent(next.linkedin)
          setTwitterContent(next.twitter)
          setSavedBaseline({ ...next, imageUrl: result.imageUrl })
          setSaveStatus('saved')
          setLastSaved(new Date())
          if (!quiet) toast.success('Draft saved')
        } else {
          setSavedBaseline({ ...snapshot, imageUrl: result.imageUrl })
          setSaveStatus('unsaved')
        }

        router.refresh()
        return result
      } catch (e) {
        if (epochRef.current !== epoch) return null
        const msg = e instanceof Error ? e.message : 'Save failed'
        setSaveStatus('error')
        setSaveError(msg)
        toast.error(msg)
        return null
      }
    },
    [postIdParam, router],
  )

  const enqueueSave = useCallback(
    (quiet: boolean) => {
      const run = tailRef.current.then(() => executeSave(quiet))
      tailRef.current = run.then(
        () => undefined,
        () => undefined,
      )
      return run
    },
    [executeSave],
  )

  const flushLatest = useCallback(async () => {
    let saved: Post | null = null
    for (let attempt = 0; attempt < 4; attempt += 1) {
      const revision = revisionRef.current
      const imageId = imagesRef.current[0]?.id ?? null
      saved = await enqueueSave(true)
      if (!saved) return null
      const stable =
        revisionRef.current === revision &&
        (imagesRef.current[0]?.id ?? null) === imageId
      if (stable) return saved
    }
    return null
  }, [enqueueSave])

  const openPublishPreview = (options?: { retryFailed?: boolean }) => {
    if (!title.trim()) {
      toast.error('Please add a title for your post')
      return
    }
    let publishTo = selectedAccounts(platformsRef.current)
    if (options?.retryFailed) {
      const state = publication
      if (!state?.retryFailedEligible || !state.publicationRequestId) {
        toast.error('Review and confirm a new publication to resend changed content.')
        return
      }
      const failedPlatforms = state.destinations
        .filter((destination) => destination.outcome === 'failed')
        .map((destination) => destination.platform)
      if (failedPlatforms.length === 0) {
        toast.error('Nothing failed for this attempt. Use Publish for a new confirmation.')
        return
      }
      publishTo = failedPlatforms
      publicationRequestIdRef.current = state.publicationRequestId
    }
    if (publishTo.length === 0) {
      toast.error('Please select at least one platform first')
      return
    }
    if (publishTo.includes('linkedin') && !linkedinConnected) {
      toast.error('Connect LinkedIn in Settings to publish there.')
      return
    }
    if (publishTo.includes('twitter') && !twitterConnected) {
      toast.error('Connect Twitter / X in Settings to publish there.')
      return
    }

    const fields = fieldsRef.current
    const destinations = publishTo.map((platform) => ({
      id: platform,
      label: platformLabel(platform),
      text: resolvedDestinationText(fields, platform),
    }))
    const blocked = destinations.find((destination) => {
      if (!destination.text) return true
      return destination.text.length > textLimit(destination.id)
    })
    if (blocked) {
      toast.error(
        blocked.text
          ? `${blocked.label} text must be at most ${textLimit(blocked.id)} characters.`
          : `Add content for ${blocked.label} before publishing.`,
      )
      return
    }

    const imageOmitted = imagesRef.current.length > 0 || Boolean(serverImageRef.current)
    if (!options?.retryFailed) {
      publicationRequestIdRef.current = crypto.randomUUID()
    }
    setPublishPreview({ destinations, imageOmitted })
  }

  const releasePublishing = () => {
    publishingRef.current = false
    if (mountedRef.current) setPublishing(false)
  }

  const requestFreshReview = () => {
    toast.error('The draft changed. Review it again before publishing.')
    openPublishPreview()
  }

  const confirmPublish = async () => {
    if (publishingRef.current) return
    const preview = publishPreview
    if (!preview) return

    publishingRef.current = true
    setPublishing(true)
    setPublishPreview(null)

    const epoch = epochRef.current
    const revision = revisionRef.current
    const postId = postIdRef.current
    const accounts = preview.destinations.map((destination) => destination.id)
    const reviewedFields = { ...fieldsRef.current }

    const matchesConfirmation = () => {
      if (epochRef.current !== epoch) return false
      if (postId && postIdRef.current !== postId) return false
      if (revisionRef.current !== revision) return false
      if (!sameDraft(reviewedFields, fieldsRef.current)) return false
      return preview.destinations.every(
        (destination) =>
          resolvedDestinationText(fieldsRef.current, destination.id) === destination.text,
      )
    }

    try {
      if (!matchesConfirmation()) {
        requestFreshReview()
        return
      }

      const saved = await flushLatest()
      if (!mountedRef.current || epochRef.current !== epoch) return
      if (!matchesConfirmation()) {
        requestFreshReview()
        return
      }
      if (!saved || postIdRef.current !== saved.id) {
        toast.error('The draft was not saved, so nothing was published.')
        return
      }

      const draftPayload = buildPayload({
        ...reviewedFields,
        serverImageUrl: serverImageRef.current,
      })
      const publicationRequestId = publicationRequestIdRef.current
      if (!publicationRequestId) {
        toast.error('Review the draft again before publishing.')
        return
      }
      const publishBody = {
        publicationRequestId,
        title: draftPayload.title,
        rawContent: draftPayload.rawContent,
        formattedContent: Object.fromEntries(
          preview.destinations.map((destination) => [destination.id, destination.text]),
        ),
        imageUrl: draftPayload.imageUrl,
        publishTo: accounts,
      }

      const res = await fetch(`/api/posts/${saved.id}/publish`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(publishBody),
      })
      let body: unknown = null
      try {
        body = await res.json()
      } catch {
        body = null
      }
      if (!mountedRef.current || epochRef.current !== epoch || postIdRef.current !== saved.id) return

      const parsed = parsePublishResponse(res.status, body)
      if (!parsed.publishResults && !parsed.ok) {
        throw new ApiError(res.status, parsed.error || 'Publish failed')
      }

      const results = parsed.publishResults ?? {}
      const postData = parsed.data as Post | undefined
      const responseRequestId =
        parsed.publicationRequestId ??
        postData?.publication?.publicationRequestId ??
        publicationRequestId ??
        undefined
      if (postData?.publication) {
        setPublication(postData.publication)
        if (postData.publication.publicationRequestId) {
          publicationRequestIdRef.current = postData.publication.publicationRequestId
        }
      } else if (responseRequestId && parsed.publishResults) {
        setPublication(
          publicationFromResults(responseRequestId, parsed.publishResults, false),
        )
        publicationRequestIdRef.current = responseRequestId
      }
      const failed = accounts.filter((platform) => results[platform]?.ok !== true)
      const hasSuccess = accounts.some((platform) => results[platform]?.ok === true)
      const unchanged = revisionRef.current === revision && sameDraft(reviewedFields, fieldsRef.current)

      if (postData && (parsed.ok || hasSuccess) && unchanged) {
        const next = {
          title: postData.title,
          content: postData.content,
          linkedin: postData.platforms.find((p) => p.name === 'linkedin')?.content ?? '',
          twitter: postData.platforms.find((p) => p.name === 'twitter')?.content ?? '',
        }
        fieldsRef.current = next
        setTitle(next.title)
        setContent(next.content)
        setLinkedinContent(next.linkedin)
        setTwitterContent(next.twitter)
        setSavedBaseline({ ...next, imageUrl: postData.imageUrl })
        for (const img of imagesRef.current) URL.revokeObjectURL(img.url)
        imagesRef.current = []
        setImages([])
        serverImageRef.current = postData.imageUrl ?? null
        setServerImageUrl(postData.imageUrl ?? null)
        setSaveStatus(failed.length === 0 ? 'saved' : 'unsaved')
        if (failed.length === 0) setLastSaved(new Date())
      } else if (!parsed.ok) {
        setSaveStatus((status) => (status === 'error' ? status : 'unsaved'))
        if (!unchanged) void enqueueSave(true)
      } else {
        setSaveStatus((status) => (status === 'error' ? status : 'unsaved'))
        void enqueueSave(true)
      }

      if (parsed.publishResults) {
        const toastMessage = publishToastMessage(accounts, parsed.publishResults)
        if (toastMessage.variant === 'success') toast.success(toastMessage.message)
        else if (toastMessage.variant === 'warning') toast.warning(toastMessage.message)
        else toast.error(toastMessage.message)
      } else if (parsed.ok) {
        toast.success(
          accounts.length === 1
            ? `Published to ${platformLabel(accounts[0])}`
            : 'Published to selected platforms',
        )
      }
      router.refresh()
    } catch (e) {
      if (!mountedRef.current || epochRef.current !== epoch) return
      const msg = e instanceof Error ? e.message : 'Publish failed'
      toast.error(msg)
    } finally {
      releasePublishing()
    }
  }

  useEffect(() => {
    if (loading || loadError) return
    if (!isDirty || saveStatus === 'saving' || saveStatus === 'error') return

    const debounceTimer = setTimeout(() => {
      void enqueueSave(true)
    }, 2000)

    return () => clearTimeout(debounceTimer)
  }, [loading, loadError, isDirty, saveStatus, enqueueSave, title, content, linkedinContent, twitterContent, images, serverImageUrl])


  const handleImageChange = (newImages: ImageFile[]) => {
    imagesRef.current = newImages
    noteEdit()
    setImages(newImages)
  }

  const handlePlatformToggle = (platform: PlatformId, selected: boolean) => {
    setSelectedPlatforms((prev) => ({ ...prev, [platform]: selected }))
    setPublishPreview(null)
  }

  const handleGenerate = async () => {
    const rawContent = content.trim() || title.trim()
    if (!rawContent) {
      toast.error('Add a title or content before generating with AI')
      return
    }

    const platforms: ('linkedin' | 'twitter')[] = []
    if (selectedPlatforms.linkedin) platforms.push('linkedin')
    if (selectedPlatforms.twitter) platforms.push('twitter')
    if (platforms.length === 0) {
      toast.error(
        'Turn on at least one platform under Platforms (connect the account if the switch is disabled).',
      )
      return
    }

    const picked = formattingTemplates.find(
      (t) => t.id === selectedFormattingTemplateId,
    )
    let templatePrompt: string | undefined
    if (picked?.content) {
      const promptCheck = templatePromptForGeneration(picked.content)
      if (!promptCheck.ok) {
        if (promptCheck.reason === 'oversized') {
          toast.error(
            `This template is ${promptCheck.length.toLocaleString()} characters. AI accepts up to ${NEW_PROMPT_MAX.toLocaleString()} — copy and shorten without changing the saved template.`,
          )
        }
        return
      }
      templatePrompt = promptCheck.templatePrompt
    }

    const epoch = epochRef.current
    const revision = revisionRef.current
    setAiGenerating(true)
    try {
      const data = await fetchJson<{ linkedin?: string; twitter?: string }>(
        '/api/ai/generate-post',
        {
          method: 'POST',
          body: JSON.stringify({
            rawContent,
            title: title.trim() || undefined,
            platforms,
            ...(templatePrompt ? { templatePrompt } : {}),
          }),
        },
      )
      if (epochRef.current !== epoch || revisionRef.current !== revision) return
      if (data.linkedin !== undefined) {
        fieldsRef.current = { ...fieldsRef.current, linkedin: data.linkedin }
        noteEdit()
        setLinkedinContent(data.linkedin)
      }
      if (data.twitter !== undefined) {
        fieldsRef.current = { ...fieldsRef.current, twitter: data.twitter }
        noteEdit()
        setTwitterContent(data.twitter)
      }
      toast.success('Generated platform posts')
    } catch (e) {
      if (e instanceof ApiError && e.status === 403) {
        toast.error('Monthly AI generation limit reached', {
          description: 'Upgrade to Pro for unlimited generations.',
          action: { label: 'Upgrade', onClick: () => router.push('/billing') },
        })
      } else {
        toast.error(e instanceof Error ? e.message : 'Generation failed')
      }
    } finally {
      if (mountedRef.current) setAiGenerating(false)
    }
  }

  const handleSaveDraft = () => {
    setActionInFlight('save')
    void enqueueSave(false)
  }

  const handlePublish = () => {
    if (publishingRef.current) return
    openPublishPreview()
  }

  const handleRetryFailed = () => {
    if (publishingRef.current) return
    openPublishPreview({ retryFailed: true })
  }

  const showRetryFailed =
    Boolean(publication?.retryFailedEligible) &&
    publication?.destinations.some((destination) => destination.outcome === 'failed')

  const selectedFormattingTemplate = useMemo(
    () => formattingTemplates.find((t) => t.id === selectedFormattingTemplateId),
    [formattingTemplates, selectedFormattingTemplateId],
  )

  const selectedTemplatePromptCheck = useMemo(() => {
    if (!selectedFormattingTemplate?.content) return null
    return templatePromptForGeneration(selectedFormattingTemplate.content)
  }, [selectedFormattingTemplate])

  const copySelectedTemplateBody = async () => {
    if (!selectedFormattingTemplate?.content) return
    try {
      await navigator.clipboard.writeText(selectedFormattingTemplate.content)
      toast.success('Template body copied')
    } catch {
      toast.error('Could not copy to clipboard')
    }
  }

  const loadMoreTemplates = async () => {
    if (!templateMeta?.hasMore) return
    const offset = templateMeta.offset + templateMeta.limit
    try {
      const page = await fetchJsonWithMeta<Template[]>(
        `/api/templates?limit=${templateMeta.limit}&offset=${offset}`,
      )
      setFormattingTemplates((prev) => {
        const ids = new Set(prev.map((template) => template.id))
        return [...prev, ...page.data.filter((template) => !ids.has(template.id))]
      })
      setTemplateMeta(page.meta ?? null)
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Failed to load templates')
    }
  }

  const openReview = useCallback((dialog: HTMLDialogElement | null) => {
    if (!dialog) return
    dialog.showModal()
    dialog.querySelector('h2')?.focus()
    return () => dialog.close()
  }, [])

  useEffect(() => {
    if (saveStatus !== 'saving') {
      setActionInFlight(null)
    }
  }, [saveStatus])

  if (loading) {
    return (
      <div className="p-6 lg:p-8 max-w-7xl mx-auto">
        <EditorSkeleton />
      </div>
    )
  }

  if (loadError && (postIdParam || templateIdParam)) {
    return (
      <div className="p-8 max-w-6xl mx-auto">
        <p className="text-destructive text-sm mb-4">{loadError}</p>
        <Button type="button" variant="outline" onClick={() => router.push('/posts')}>
          Back to posts
        </Button>
      </div>
    )
  }

  const heading = currentPostId || postIdParam ? 'Edit Post' : 'New Post'

  return (
    <div className="p-6 lg:p-8 max-w-7xl mx-auto">
      <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-4xl font-semibold">{heading}</h1>
          <p className="text-muted-foreground">Create and publish your content</p>
        </div>
        <SaveStatusIndicator status={indicatorStatus} lastSaved={lastSaved} />
      </div>

      <section className="mb-8">
        <div className="grid gap-6 xl:grid-cols-3">
          <div className="xl:col-span-2 space-y-6">
            <div className="rounded-xl border border-border bg-card p-4 sm:p-6">
              <div>
            <label htmlFor="title" className="block text-sm font-medium mb-2">
              Title
            </label>
            <input
              id="title"
              type="text"
              value={title}
              onChange={(e) => {
                fieldsRef.current = { ...fieldsRef.current, title: e.target.value }
                noteEdit()
                setTitle(e.target.value)
              }}
              placeholder="Enter a title for your post..."
              className="w-full rounded-md border border-input bg-surface-raised px-3 py-2.5 text-base focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            />
          </div>

              <div className="mt-4">
            <label htmlFor="content" className="block text-sm font-medium mb-2">
              Content
            </label>
            <textarea
              id="content"
              value={content}
              onChange={(e) => {
                fieldsRef.current = { ...fieldsRef.current, content: e.target.value }
                noteEdit()
                setContent(e.target.value)
              }}
              placeholder="Write your post content here..."
              className="w-full min-h-36 rounded-md border border-input bg-surface-raised px-3 py-2 text-base resize-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              aria-describedby="content-hint"
            />
            <p id="content-hint" className="text-xs text-muted-foreground mt-1">
              This content will be used as the base for your platform-specific posts.
            </p>
          </div>

              <div className="mt-4">
                <h3 className="text-sm font-medium">Reference image</h3>
                <p id="reference-image-notice" className="my-2 text-sm text-muted-foreground">
                  Saved with your draft. Anyone with the image link can view it.
                  LinkedIn and X receive text only.
                </p>
                {serverImageUrl && !images.length && (
                  <div className="mb-3 flex items-center gap-3">
                    <Image src={serverImageUrl} alt="Saved reference" width={80} height={80}
                      unoptimized className="size-20 rounded-md object-cover" />
                    <Button type="button" variant="outline" onClick={() => {
                      serverImageRef.current = null
                      setServerImageUrl(null)
                      noteEdit()
                    }}>
                      Remove reference image
                    </Button>
                  </div>
                )}
                <ImageUpload images={images} onChange={handleImageChange} maxImages={1} />
              </div>
            </div>

            <div className="rounded-xl border border-border bg-card p-4 sm:p-6">
              <label
                htmlFor="formatting-template"
                className="block text-sm font-medium mb-2"
              >
                Template for AI (optional)
              </label>
              <select
                id="formatting-template"
                value={selectedFormattingTemplateId}
                onChange={(e) => setSelectedFormattingTemplateId(e.target.value)}
                className="w-full max-w-md rounded-md border border-input bg-surface-raised px-3 py-2.5 text-base focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                aria-label="Template for AI formatting"
              >
                <option value="">Default formatting</option>
                {selectedFormattingTemplateId &&
                  !formattingTemplates.some((t) => t.id === selectedFormattingTemplateId) && (
                    <option value={selectedFormattingTemplateId}>Selected template</option>
                  )}
                {formattingTemplates.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                    {t.isSystem ? ' (built-in)' : ''}
                  </option>
                ))}
              </select>
              {templateMeta?.hasMore && (
                <Button
                  type="button"
                  variant="outline"
                  className="mt-2"
                  onClick={() => void loadMoreTemplates()}
                >
                  Load more templates
                </Button>
              )}
              <p className="text-xs text-muted-foreground mt-1">
                Leave as default or pick a saved template to steer tone and structure. Generation
                runs only for platforms you have turned on under Platforms.
              </p>
              {selectedTemplatePromptCheck &&
                !selectedTemplatePromptCheck.ok &&
                selectedTemplatePromptCheck.reason === 'oversized' && (
                  <div
                    className="mt-3 rounded-md border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs text-amber-950 dark:text-amber-100"
                    role="status"
                  >
                    <p>
                      This template is{' '}
                      {selectedTemplatePromptCheck.length.toLocaleString()} characters. AI accepts
                      up to {NEW_PROMPT_MAX.toLocaleString()} for generation.
                    </p>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="mt-2"
                      onClick={() => void copySelectedTemplateBody()}
                    >
                      Copy template body
                    </Button>
                  </div>
                )}
              <div className="mt-4">
                <Button
                  variant="contrast"
                  onClick={() => void handleGenerate()}
                  disabled={aiGenerating}
                  className="w-full sm:w-auto"
                >
                  <Sparkles className="size-4 mr-2" />
                  {aiGenerating ? 'Generating…' : 'Generate with AI'}
                </Button>
              </div>
            </div>
          </div>
          <div className="xl:col-span-1 space-y-6">
            <div className="rounded-xl border border-border bg-card p-4 sm:p-6">
              <h2 className="text-lg font-semibold mb-3">Platforms</h2>
              <div className="grid gap-3">
                <PlatformToggle
                  id="linkedin"
                  label="LinkedIn"
                  selected={selectedPlatforms.linkedin}
                  onChange={(selected) => handlePlatformToggle('linkedin', selected)}
                  connected={linkedinConnected}
                  username={linkedinDisplayName}
                  usernamePrefix=""
                />
                <PlatformToggle
                  id="twitter"
                  label="Twitter/X"
                  selected={selectedPlatforms.twitter}
                  onChange={(selected) => handlePlatformToggle('twitter', selected)}
                  connected={twitterConnected}
                  username={twitterDisplayName}
                />
              </div>
            </div>

            <div className="rounded-xl border border-border bg-card p-4 sm:p-6">
              <h2 className="text-lg font-semibold mb-3">Actions</h2>
              <div className="flex flex-col gap-3">
                {saveStatus === 'error' && (
                  <Button
                    type="button"
                    variant="outline"
                    onClick={handleSaveDraft}
                    className="w-full"
                  >
                    Retry save
                  </Button>
                )}
                {saveError && (
                  <p className="text-xs text-destructive" role="alert">{saveError}</p>
                )}
                <Button
                  type="button"
                  variant="outline"
                  onClick={handleSaveDraft}
                  className="w-full"
                  disabled={saveStatus === 'saving'}
                >
                  {saveStatus === 'saving' && actionInFlight === 'save' ? (
                    <Loader2 className="size-4 mr-2 animate-spin" />
                  ) : (
                    <Save className="size-4 mr-2" />
                  )}
                  {saveStatus === 'saving' && actionInFlight === 'save' ? 'Saving…' : 'Save Draft'}
                </Button>
                <Button
                  type="button"
                  onClick={handlePublish}
                  className="w-full"
                  disabled={publishing || saveStatus === 'saving'}
                >
                  {publishing ? (
                    <Loader2 className="size-4 mr-2 animate-spin" />
                  ) : (
                    <Send className="size-4 mr-2" />
                  )}
                  {publishing ? 'Publishing…' : 'Publish'}
                </Button>
                {showRetryFailed && (
                  <Button
                    type="button"
                    variant="outline"
                    onClick={handleRetryFailed}
                    className="w-full"
                    disabled={publishing || saveStatus === 'saving'}
                  >
                    Retry failed destinations
                  </Button>
                )}
              </div>
            </div>
          </div>
        </div>
      </section>

      {publication && publication.destinations.length > 0 && (
        <section className="mb-8" aria-labelledby="delivery-status-title">
          <h2 id="delivery-status-title" className="text-lg font-semibold mb-3">
            Delivery status
          </h2>
          <ul className="space-y-2 rounded-lg border border-border bg-card p-4">
            {publication.destinations.map((destination) => (
              <li
                key={destination.platform}
                className="flex flex-col gap-1 text-sm sm:flex-row sm:items-center sm:justify-between"
              >
                <span className="font-medium">{platformLabel(destination.platform)}</span>
                <span className="text-muted-foreground">
                  {deliveryOutcomeLabel(destination.outcome)}
                  {destination.errorMessage ? ` — ${destination.errorMessage}` : ''}
                </span>
              </li>
            ))}
          </ul>
          {publication.destinations.some((d) => d.outcome === 'uncertain') && (
            <p className="mt-2 text-sm text-muted-foreground">
              Uncertain delivery is never resent automatically. Check the network, then confirm a
              new publication if you still need to post.
            </p>
          )}
        </section>
      )}

      <section className="mb-8">
        <h2 className="text-lg font-semibold mb-4">Previews</h2>
        <div className="grid gap-6 lg:grid-cols-2">
          <LinkedInPreview
            content={linkedinContent || content}
            onChange={(value) => {
              fieldsRef.current = { ...fieldsRef.current, linkedin: value }
              noteEdit()
              setLinkedinContent(value)
            }}
            editable={selectedPlatforms.linkedin}
            authorName={linkedinDisplayName ?? viewerDisplayName}
            authorAvatarUrl={viewerAvatarUrl}
          />
          <TwitterPreview
            content={twitterContent || content}
            onChange={(value) => {
              fieldsRef.current = { ...fieldsRef.current, twitter: value }
              noteEdit()
              setTwitterContent(value)
            }}
            editable={selectedPlatforms.twitter}
            authorName={viewerDisplayName}
            authorHandle={viewerHandle}
            authorAvatarUrl={viewerAvatarUrl}
          />
        </div>
      </section>

      {publishPreview && (
        <dialog
          ref={openReview}
          onCancel={() => setPublishPreview(null)}
          aria-labelledby="publish-confirm-title"
          className="m-auto w-[calc(100%-2rem)] max-w-lg rounded-lg border border-border bg-card p-0 text-foreground shadow-lg backdrop:bg-black/60"
        >
          <div className="flex max-h-[85dvh] flex-col p-5">
            <h2 tabIndex={-1} id="publish-confirm-title" className="text-lg font-semibold">
              Review before publishing
            </h2>
            <div className="mt-4 space-y-4 overflow-y-auto overscroll-contain [overflow-wrap:anywhere]">
              {publishPreview.destinations.map((destination) => (
                <div key={destination.id}>
                  <p className="text-sm font-medium">{destination.label}</p>
                  <p className="mt-1 whitespace-pre-wrap text-sm text-muted-foreground">
                    {destination.text}
                  </p>
                </div>
              ))}
              {publishPreview.imageOmitted && (
                <p className="text-sm text-muted-foreground">
                  The image stays on this draft. LinkedIn and X receive text only.
                </p>
              )}
            </div>
            <div className="mt-6 flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setPublishPreview(null)}>
                Cancel
              </Button>
              <Button type="button" onClick={() => void confirmPublish()} disabled={publishing}>
                Publish now
              </Button>
            </div>
          </div>
        </dialog>
      )}
    </div>
  )
}
