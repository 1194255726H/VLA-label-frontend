import { aiLabels } from '../services/aiManagementApi'

export function AiUrgencyBadge({ preAnnotation, modelDescription }: { preAnnotation?: boolean; modelDescription?: boolean }) {
  if (!preAnnotation && !modelDescription) return null
  const labels = [preAnnotation && aiLabels.pre_annotation, modelDescription && aiLabels.model_description].filter(Boolean)
  return <span className="ai-urgent-badge" title={labels.join('、')}>加急</span>
}
