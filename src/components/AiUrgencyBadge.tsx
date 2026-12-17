import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { aiLabels } from '../services/aiManagementApi'
import { projectApi } from '../services/managementApi'
import { productApi } from '../services/productApi'
import type { ManagedProject, Product, VideoListItem } from '../types/api'

const urgencyFields = [
  {
    label: aiLabels.pre_annotation, marked: 'hasUrgentPreAnnotation', configured: 'preAnnotationUrgentEnabled', enabled: 'preAnnotationEnabled',
  },
  {
    label: aiLabels.model_description, marked: 'hasUrgentModelDescription', configured: 'modelDescriptionUrgentEnabled', enabled: 'modelDescriptionEnabled',
  },
] as const

type UrgencyScope = Product | ManagedProject
type AiUrgencyBadgeProps = { scope: UrgencyScope } | { video: VideoListItem }

export function AiUrgencyBadge(props: AiUrgencyBadgeProps) {
  if ('video' in props) {
    const { video } = props
    return video.preAnnotationUrgentAt || video.modelDescriptionUrgentAt
      ? <span className="ai-urgent-badge">加急</span>
      : null
  }

  const { scope } = props
  if (urgencyFields.some(({ configured }) => scope[configured])) return <AiUrgencyTooltipBadge scope={scope} />
  return urgencyFields.some(({ marked }) => scope[marked])
    ? <span className="ai-urgent-badge">加急</span>
    : null
}

function AiUrgencyTooltipBadge({ scope }: { scope: UrgencyScope }) {
  const [open, setOpen] = useState(false)
  const [loaded, setLoaded] = useState<{ scope: UrgencyScope; detail: UrgencyScope }>()
  const badgeRef = useRef<HTMLSpanElement>(null)
  const tooltipRef = useRef<HTMLSpanElement>(null)
  const tooltipId = useId()
  const detail = loaded?.scope === scope ? loaded.detail : undefined
  const configuredFields = urgencyFields.filter(({ configured }) => scope[configured])
  const needsDetail = configuredFields.some(({ enabled }) => scope[enabled] === undefined)
  const messages = configuredFields.flatMap(({ label, enabled }) => {
    const aiEnabled = scope[enabled] ?? detail?.[enabled]
    if (aiEnabled === undefined) return []
    return [aiEnabled ? `${label}已加急` : `${label}加急已暂停`]
  })
  const message = messages.length ? `${messages.join('；')}。` : ''

  useEffect(() => {
    if (!open || !needsDetail || detail) return
    const controller = new AbortController()
    const api = 'completionNode' in scope ? projectApi : productApi
    api.detail(scope.id, { cache: 'no-store', signal: controller.signal }).then((value) => {
      if (!controller.signal.aborted) setLoaded({ scope, detail: value })
    }).catch(() => {
      // Retry on the next hover without guessing the missing AI status.
    })
    return () => controller.abort()
  }, [open, needsDetail, detail, scope])

  useLayoutEffect(() => {
    const badge = badgeRef.current
    const tooltip = tooltipRef.current
    if (!open || !badge || !tooltip) return

    const anchor = badge.getBoundingClientRect()
    const { width, height } = tooltip.getBoundingClientRect()
    const edge = 12
    const gap = 8
    const center = (anchor.left + anchor.right) / 2
    const left = Math.max(edge, Math.min(center - width / 2, window.innerWidth - width - edge))
    const above = anchor.top >= height + gap + edge
    const top = above ? anchor.top - height - gap : anchor.bottom + gap
    tooltip.style.left = `${left}px`
    tooltip.style.top = `${top}px`
    tooltip.style.setProperty('--ai-urgent-arrow-left', `${Math.max(10, Math.min(center - left, width - 10))}px`)
    tooltip.dataset.placement = above ? 'above' : 'below'
    tooltip.style.visibility = 'visible'

    const dismiss = () => setOpen(false)
    window.addEventListener('scroll', dismiss, true)
    window.addEventListener('resize', dismiss)
    return () => {
      window.removeEventListener('scroll', dismiss, true)
      window.removeEventListener('resize', dismiss)
    }
  }, [open, message])

  return <>
    <span
      ref={badgeRef}
      className="ai-urgent-badge"
      tabIndex={0}
      aria-describedby={open && message ? tooltipId : undefined}
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => { if (!badgeRef.current?.matches(':focus-visible')) setOpen(false) }}
      onFocus={() => setOpen(true)}
      onBlur={() => setOpen(false)}
      onKeyDown={(event) => { if (event.key === 'Escape') setOpen(false) }}
    >加急</span>
    {open && message && createPortal(<span ref={tooltipRef} id={tooltipId} className="ai-urgent-tooltip" role="tooltip">{message}</span>, document.body)}
  </>
}
