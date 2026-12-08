import type { VideoListItem } from '../types/api'
import { aiFeatures, aiLabels, urgentAt } from '../services/aiManagementApi'
export function AiUrgencyBadge({ video }: { video: VideoListItem }) {
  const urgent = aiFeatures.filter((feature) => urgentAt(video, feature))
  return urgent.length ? <span className="ai-urgent-badge" title={urgent.map((feature) => aiLabels[feature]).join('、')}>加急</span> : null
}
