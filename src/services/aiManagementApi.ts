import { productApi } from './productApi'
import { projectApi } from './managementApi'
import { request } from './api'
import { runtimeConfig } from '../config/runtime'
import type { TaskNode, VideoListItem } from '../types/api'
import { nodeLabels, taskNodeApiValues } from '../utils/node'

export const aiFeatures = ['pre_annotation', 'model_description'] as const
export type AiFeature = typeof aiFeatures[number]
export const aiLabels: Record<AiFeature, string> = { pre_annotation: 'AI 预处理', model_description: 'AI 描述' }
export type AiScope = { kind: 'products' | 'projects'; id: string }
export type AiUrgentSwitches = Record<`${AiFeature}_urgent_enabled`, boolean>
export interface AiSwitches {
  pre_annotation_enabled: boolean
  model_description_enabled: boolean
  effective_pre_annotation_enabled?: boolean
  effective_model_description_enabled?: boolean
  ai_switches?: Partial<Record<AiFeature, { enabled: boolean; blocked_by: string }>>
}
export function aiBlockedReason(state: AiSwitches, feature: AiFeature) {
  const blocked = state.ai_switches?.[feature]?.blocked_by
  if (state[`effective_${feature}_enabled`] === undefined && !state.ai_switches?.[feature]) return '接口未返回该 AI 功能的生效状态'
  return blocked === 'product' ? '生产项目已关闭该 AI 功能，需先在所属生产项目开启' : blocked === 'global' ? '平台总闸已关闭，请联系管理员' : '数据集自身已关闭该 AI 功能'
}
export interface BatchItem { video_id: number; success?: boolean; released?: boolean; code?: string; message?: string }
export interface BatchResult { total: number; success?: number; failed?: number; released?: number; skipped?: number; items: BatchItem[] }
export type UrgentResult = Partial<Record<AiFeature, { marked?: number; already_urgent?: number; skipped?: number; cleared?: number; not_urgent?: number }>>
export function assignable(video: VideoListItem) { return video.stage === 'human_processing' && !video.currentAssigneeId && video.videoStatus === 'pending' && Boolean(nodeLabels[video.currentNode]) }
export function releasable(video: VideoListItem) {
  return video.stage === 'human_processing'
    && Boolean(video.currentAssigneeId)
    && (video.videoStatus === 'pending' || video.videoStatus === 'in_progress')
    && Object.hasOwn(nodeLabels, video.currentNode)
}
export function isAiStageRunning(video: VideoListItem) {
  if (video.stage !== 'pre_annotation' && video.stage !== 'model_description') return false
  const status = video.stage === 'pre_annotation' ? video.preAnnotationStatus : video.modelDescriptionStatus
  return video.stageStatus === 'running' || status === 'running'
}
export function preAnnotationAction(video: VideoListItem): 'skip' | 'advance' | undefined {
  if (video.stage !== 'pre_annotation' || isAiStageRunning(video)) return undefined
  const status = video.stageStatus ?? video.preAnnotationStatus
  if (status === 'failed' || status === 'cancelled') return 'advance'
  if (status === 'queued' || status === 'retrying') return 'skip'
  return undefined
}
export function canSkipModelDescription(video: VideoListItem) {
  if (video.stage !== 'model_description' || isAiStageRunning(video)) return false
  const status = video.stageStatus ?? video.modelDescriptionStatus
  return status === 'queued' || status === 'retrying' || status === 'failed'
}
interface AiSkipItem { video_id: number; ok: boolean; code?: string; message?: string; stage?: string; stage_status?: string }
function positiveId(value: string) { return /^\d+$/.test(value) && Number.isSafeInteger(Number(value)) && Number(value) > 0 }
function skipBody(reason: string) {
  if (reason.length > 500) throw new Error('原因不能超过 500 字')
  return reason.trim() ? { reason: reason.trim() } : {}
}
async function skipAiBatch(projectId: string, stage: 'pre-annotation' | 'model-description', ids: string[], reason = '') {
  if (!positiveId(projectId) || ids.some((id) => !positiveId(id))) throw new Error('数据集或视频 ID 无效')
  if (!ids.length || ids.length > 200) throw new Error('每批跳过数量应为 1 到 200 条')
  if (runtimeConfig.apiMode === 'mock') throw new Error('批量跳过请使用真实接口模式测试')
  const body = { ...skipBody(reason), video_ids: ids.map(Number) }
  return request<{ items: AiSkipItem[] }>(`/api/projects/${encodeURIComponent(projectId)}/${stage}/skip`, { method: 'POST', body: JSON.stringify(body) })
}
export const batchChunks = <T,>(items: T[]) => Array.from({ length: Math.ceil(items.length / 200) }, (_, index) => items.slice(index * 200, (index + 1) * 200))
const scopePath = (scope: AiScope) => `/api/${scope.kind}/${encodeURIComponent(scope.id)}`
export const aiManagementApi = {
  async skipPreAnnotation(projectId: string, videoId: string, reason = ''): Promise<void> {
    if (!positiveId(projectId) || !positiveId(videoId)) throw new Error('数据集或视频 ID 无效')
    const body = skipBody(reason)
    if (runtimeConfig.apiMode === 'mock') throw new Error('跳过 AI 预处理请使用真实接口模式测试')
    await request(`/api/projects/${encodeURIComponent(projectId)}/videos/${encodeURIComponent(videoId)}/pre-annotation/skip`, { method: 'POST', body: JSON.stringify(body) })
  },
  async advancePreAnnotation(projectId: string, videoId: string, reason = ''): Promise<void> {
    if (!positiveId(projectId) || !positiveId(videoId)) throw new Error('数据集或视频 ID 无效')
    const body = skipBody(reason)
    if (runtimeConfig.apiMode === 'mock') throw new Error('预标注失败放行请使用真实接口模式测试')
    await request(`/api/projects/${encodeURIComponent(projectId)}/videos/${encodeURIComponent(videoId)}/pre-annotation/advance`, { method: 'POST', body: JSON.stringify(body) })
  },
  skipPreAnnotations(projectId: string, ids: string[], reason = '') {
    return skipAiBatch(projectId, 'pre-annotation', ids, reason)
  },
  skipModelDescriptions(projectId: string, ids: string[]) {
    return skipAiBatch(projectId, 'model-description', ids)
  },
  async switches(scope: AiScope, signal?: AbortSignal): Promise<AiSwitches> {
    if (runtimeConfig.apiMode === 'mock') {
      const detail = scope.kind === 'products' ? await productApi.detail(scope.id) : await projectApi.detail(scope.id)
      const own = { pre_annotation_enabled: detail.preAnnotationEnabled !== false, model_description_enabled: detail.modelDescriptionEnabled !== false }
      if (scope.kind === 'products') return own
      const productId = (detail as { productId?: string }).productId
      const parent = productId ? await productApi.detail(productId) : undefined
      return { ...own, effective_pre_annotation_enabled: own.pre_annotation_enabled && parent?.preAnnotationEnabled !== false, effective_model_description_enabled: own.model_description_enabled && parent?.modelDescriptionEnabled !== false }
    }
    return request(`${scopePath(scope)}/ai-switches`, { cache: 'no-store', signal })
  },
  async assign(projectId: string, items: Array<{ videoId: string; node: TaskNode; assigneeId: string }>): Promise<BatchResult> {
    if (!items.length || items.length > 200) throw new Error('每批分配数量应为 1 到 200 条')
    if (runtimeConfig.apiMode === 'mock') throw new Error('批量分配请使用真实接口模式测试')
    return request(`/api/projects/${encodeURIComponent(projectId)}/videos/assign`, { method: 'POST', body: JSON.stringify({ items: items.map((item) => ({ video_id: Number(item.videoId), node: taskNodeApiValues[item.node], assignee_id: Number(item.assigneeId) })) }) })
  },
  async release(projectId: string, ids: string[]): Promise<BatchResult> {
    if (!ids.length || ids.length > 200) throw new Error('每批释放数量应为 1 到 200 条')
    if (runtimeConfig.apiMode === 'mock') throw new Error('批量释放请使用真实接口模式测试')
    return request(`/api/projects/${encodeURIComponent(projectId)}/videos/release`, { method: 'POST', body: JSON.stringify({ video_ids: ids.map(Number) }) })
  },
  async urgentSwitches(scope: AiScope, signal: AbortSignal): Promise<AiUrgentSwitches> {
    const options = { cache: 'no-store', signal } as const
    const detail = scope.kind === 'products' ? await productApi.detail(scope.id, options) : await projectApi.detail(scope.id, options)
    const { preAnnotationUrgentEnabled, modelDescriptionUrgentEnabled } = detail
    if (preAnnotationUrgentEnabled === undefined || modelDescriptionUrgentEnabled === undefined) {
      throw new Error('详情接口未返回完整的加急设置')
    }
    return { pre_annotation_urgent_enabled: preAnnotationUrgentEnabled, model_description_urgent_enabled: modelDescriptionUrgentEnabled }
  },
  async updateUrgentSwitches(scope: AiScope, changes: Partial<AiUrgentSwitches>): Promise<AiUrgentSwitches> {
    if (runtimeConfig.apiMode === 'mock') throw new Error('加急开关请使用真实接口模式测试')
    const confirmed = await request<AiUrgentSwitches>(`${scopePath(scope)}/ai-urgent-switches`, { method: 'PATCH', body: JSON.stringify(changes) })
    if (typeof confirmed?.pre_annotation_urgent_enabled !== 'boolean'
      || typeof confirmed.model_description_urgent_enabled !== 'boolean'
      || aiFeatures.some((feature) => {
        const key = `${feature}_urgent_enabled` as const
        return changes[key] !== undefined && changes[key] !== confirmed[key]
      })) {
      throw new Error('接口未确认本次加急设置，请重新打开后核对')
    }
    return confirmed
  },
  async urgent(projectId: string, ids: string[], cancel: boolean, features: readonly AiFeature[]): Promise<UrgentResult> {
    if (!features.length) throw new Error('请至少选择一个 AI 环节')
    if (!ids.length || ids.length > 200) throw new Error('每批加急数量应为 1 到 200 条')
    if (!positiveId(projectId) || ids.some((id) => !positiveId(id))) throw new Error('数据集或视频 ID 无效')
    if (runtimeConfig.apiMode === 'mock') throw new Error('加急操作请使用真实接口模式测试')
    return request(`${scopePath({ kind: 'projects', id: projectId })}/videos/ai-urgent${cancel ? '/cancel' : ''}`, { method: 'POST', body: JSON.stringify({ features, video_ids: ids.map(Number) }) })
  },
}
