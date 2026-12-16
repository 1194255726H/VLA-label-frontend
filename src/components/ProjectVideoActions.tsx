import { aiLabels, aiManagementApi, assignable, releasable, preAnnotationAction } from '../services/aiManagementApi'
import { RowActionMenu } from './RowActionMenu'
import { Eye } from 'lucide-react'
import type { VideoListItem, TaskNode } from '../types/api'
import { type VideoTab } from '../utils/projectVideoList'
import { cancellationMessage } from '../utils/videoInvalidation'
import { nodeLabels } from '../utils/node'
import { annotationApi } from '../services/annotationApi'
import { annotationDataApi } from '../services/annotationDataApi'
import { useRef, useState } from 'react'

export function ProjectVideoActions({ video, tab, projectId, accountId, canManage, completionNode, onNavigate, onCopy, onChanged, onDeleted, onAssign, onRelease, onSkip, isOwner = false, onMessage }: {
  video: VideoListItem; tab: VideoTab; projectId: string; accountId: string; canManage: boolean; completionNode?: string
  onNavigate: (path: string) => void; onCopy: () => void; onChanged: () => void; onMessage: (message: string) => void
  onDeleted?: () => void
  onAssign: () => void
  onRelease: () => void
  onSkip: () => void
  isOwner?: boolean
}) {
  const [busy, setBusy] = useState(false)
  const busyRef = useRef(false)
  const url = `/projects/${encodeURIComponent(video.projectId || projectId)}/videos/${encodeURIComponent(video.id)}/annotation`
  const human = video.stage === 'human_processing'
  const failed = video.stageStatus === 'failed'
  const canProcess = human && (canManage || video.currentAssigneeId === accountId)
  const canRelease = human && Boolean(video.currentAssigneeId) && (canManage || isOwner || video.currentAssigneeId === accountId)
  const releaseEnabled = canRelease && releasable(video)
  const canCopy = canManage && tab !== 'cancelled'
  const canCancel = canManage && !['completed', 'cancelled'].includes(video.stage || '')
  const canRetry = canManage && video.stage === 'pre_annotation' && failed && ['', 'pre_annotation', 'abnormal'].includes(tab)
  const canRecut = canManage && video.stage === 'cutting' && failed && (tab === '' || tab === 'abnormal')
  const urgentFeature = canManage && (video.stage === 'pre_annotation' || video.stage === 'model_description') ? video.stage : undefined
  const urgentStatus = video.stageStatus ?? (urgentFeature === 'pre_annotation' ? video.preAnnotationStatus : video.modelDescriptionStatus)
  const urgentAt = urgentFeature === 'pre_annotation' ? video.preAnnotationUrgentAt : video.modelDescriptionUrgentAt
  const canMarkUrgent = Boolean(urgentFeature && video.id && !urgentAt && (urgentStatus === 'queued' || urgentStatus === 'retrying'))
  const missing = '暂不可用：尚未提供此操作的后端接口'
  async function perform(operation: 'retry' | 'recut' | 'cancel' | 'delete' | 'urgent') {
    if (busyRef.current) return
    if (operation === 'retry' && !canRetry || operation === 'recut' && !canRecut) return
    if (operation === 'delete' && (!window.confirm(`确认删除“${video.filename}”？删除后该数据将从数据集中移除。`))) return
    if (operation === 'cancel') {
      const endNode = (Object.keys(nodeLabels) as TaskNode[]).find((key) => nodeLabels[key] === completionNode)
      if (!window.confirm(`确认作废“${video.filename}”？${cancellationMessage({ stage: video.stage, node: video.currentNode, completionNode: endNode })}`)) return
    }
    busyRef.current = true; setBusy(true)
    try {
      if (operation === 'retry') {
        if (!video.preAnnotationJobId) throw new Error('接口未返回预标注任务 ID，无法重试')
        await annotationDataApi.retryPreAnnotation(video.preAnnotationJobId)
        onMessage('已提交重试 AI 预处理')
      } else if (operation === 'recut') {
        await annotationDataApi.forceRecut(video.id)
        onMessage('已提交重新切割')
      } else if (operation === 'urgent') {
        if (!urgentFeature || !canMarkUrgent) return
        const result = await aiManagementApi.urgent(video.projectId || projectId, [video.id], false, [urgentFeature])
        const counts = result?.[urgentFeature]
        if (counts?.marked) onMessage(`${aiLabels[urgentFeature]}已加急`)
        else if (counts?.already_urgent) onMessage('该任务已加急')
        else if (counts?.skipped) onMessage('任务状态已变化，未加急')
        else onMessage(`接口未确认 ${aiLabels[urgentFeature]}加急结果`)
      } else if (operation === 'delete') {
        await annotationDataApi.deleteVideo(video.projectId || projectId, video.id)
        onMessage('数据已删除')
        onDeleted?.()
      } else {
        const result = await annotationApi.cancelVideo(projectId, video.id, human ? video.currentNode : undefined)
        if (!result.cancelled && !result.invalidated) throw new Error('接口未确认作废结果，请刷新后检查')
        onMessage(result.cancelled ? '数据已作废' : '已标记作废并流转到下一节点')
      }
      onChanged()
    } catch (failure) { onMessage(failure instanceof Error ? failure.message : '操作失败') }
    finally { busyRef.current = false; setBusy(false) }
  }
  return <div className="row-actions">
    <button type="button" disabled={busy || !video.id} onClick={() => onNavigate(`${url}?readonly=1`)}><Eye size={15} />查看</button>
    {canProcess && <button type="button" disabled={busy} onClick={() => onNavigate(url)}>处理</button>}
    {canManage && video.stage === 'completed' && <button type="button" disabled={busy} onClick={() => onNavigate(`${url}?invalid_only=1`)}>处理</button>}
    {canRelease && <button type="button" disabled={busy || !releaseEnabled} title={releaseEnabled ? '解除分配，返回待分配池' : '当前任务不满足释放条件'} onClick={onRelease}>释放</button>}
    {canManage && assignable(video) && <button type="button" disabled={busy} onClick={onAssign}>分配</button>}
    {canManage && preAnnotationAction(video) && <button type="button" disabled={busy} onClick={onSkip}>跳过 AI 预处理</button>}
    {canManage && video.stage === 'model_description' && video.stageStatus !== 'running' && <button type="button" disabled title="AI 描述暂无单条或批量跳过接口">跳过 AI 描述</button>}
    {canRetry && <button type="button" disabled={busy || !video.preAnnotationJobId} title={!video.preAnnotationJobId ? '接口未返回预标注任务 ID' : undefined} onClick={() => void perform('retry')}>{busy ? '处理中…' : '重试 AI 预处理'}</button>}
    {canManage && video.stage === 'model_description' && failed && <><button type="button" disabled title={missing}>重新生成</button>{(tab === '' || tab === 'abnormal') && <button type="button" disabled title={missing}>人工修改</button>}</>}
    {canRecut && <button type="button" disabled={busy || !video.id} onClick={() => void perform('recut')}>{busy ? '处理中…' : '重新切割'}</button>}
    <RowActionMenu disabled={busy}>
      {canCopy && <button type="button" disabled={busy} onClick={onCopy}>复制</button>}
      {urgentFeature && <button type="button" disabled={busy || !canMarkUrgent} title={urgentAt ? `${aiLabels[urgentFeature]}已加急` : `排队中或等待重试的${aiLabels[urgentFeature]}任务可加急`} onClick={() => void perform('urgent')}>加急</button>}
      {canCancel && <button type="button" className="danger-action" disabled={busy} onClick={() => void perform('cancel')}>作废</button>}
      <button type="button" className="danger-action" disabled={busy} onClick={() => void perform('delete')}>删除</button>
    </RowActionMenu>
  </div>
}
