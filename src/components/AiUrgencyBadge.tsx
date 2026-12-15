import { useId, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { aiLabels } from '../services/aiManagementApi'
import type { ManagedProject, Product, VideoListItem } from '../types/api'
import { formatDateTime } from '../utils/date'

const urgencyFields = [
  {
    label: aiLabels.pre_annotation, marked: 'hasUrgentPreAnnotation', configured: 'preAnnotationUrgentEnabled',
    effectiveUrgent: 'effectivePreAnnotationUrgentEnabled', enabled: 'preAnnotationEnabled',
    effective: 'effectivePreAnnotationEnabled', time: 'preAnnotationUrgentAt',
  },
  {
    label: aiLabels.model_description, marked: 'hasUrgentModelDescription', configured: 'modelDescriptionUrgentEnabled',
    effectiveUrgent: 'effectiveModelDescriptionUrgentEnabled', enabled: 'modelDescriptionEnabled',
    effective: 'effectiveModelDescriptionEnabled', time: 'modelDescriptionUrgentAt',
  },
] as const

type AiUrgencyBadgeProps = { scope: Product | ManagedProject } | { video: VideoListItem; dataset?: ManagedProject }

function urgencyMessages(props: AiUrgencyBadgeProps) {
  if ('video' in props) {
    const { video, dataset } = props
    return urgencyFields.flatMap(({ label, time, enabled, effective }) => {
      if (!video[time]) return []
      const paused = dataset?.status === 'paused' || dataset?.[enabled] === false || dataset?.[effective] === false
      const messages = [`${label}已加急（${formatDateTime(video[time])}）`]
      if (paused) messages.push(`${label}加急已暂停`)
      return messages
    })
  }

  const { scope } = props
  const dataset = 'completionNode' in scope ? scope : undefined
  return urgencyFields.flatMap(({ label, marked, configured, effectiveUrgent, enabled, effective }) => {
    if (!scope[marked] && !scope[configured]) return []
    const paused = scope.status === 'paused' || scope[enabled] === false || dataset?.[effective] === false
    const messages: string[] = []
    if (scope[marked]) messages.push(`${label}已加急`)
    if (paused) messages.push(`${label}加急已暂停`)
    else if (scope[configured]) {
      messages.push(`${label}自动加急${dataset?.[effectiveUrgent] === false ? '已暂停' : '已开启'}`)
    }
    return messages
  })
}

export function AiUrgencyBadge(props: AiUrgencyBadgeProps) {
  const messages = urgencyMessages(props)
  const message = messages.length ? `${messages.join('；')}。` : ''
  const [open, setOpen] = useState(false)
  const badgeRef = useRef<HTMLSpanElement>(null)
  const tooltipRef = useRef<HTMLSpanElement>(null)
  const tooltipId = useId()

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

  if (!message) return null
  return <>
    <span
      ref={badgeRef}
      className="ai-urgent-badge"
      tabIndex={0}
      aria-describedby={open ? tooltipId : undefined}
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => { if (!badgeRef.current?.matches(':focus-visible')) setOpen(false) }}
      onFocus={() => setOpen(true)}
      onBlur={() => setOpen(false)}
      onKeyDown={(event) => { if (event.key === 'Escape') setOpen(false) }}
    >加急</span>
    {open && createPortal(<span ref={tooltipRef} id={tooltipId} className="ai-urgent-tooltip" role="tooltip">{message}</span>, document.body)}
  </>
}
