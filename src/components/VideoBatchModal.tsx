import { useEffect, useRef, useState } from 'react'
import type { TaskNode, VideoListItem } from '../types/api'
import { Modal } from './Modal'
import { SearchableSelect } from './SearchableSelect'
import { annotationDataApi, type NodeMembers } from '../services/annotationDataApi'
import { collectProjectVideos } from '../services/projectVideoQuery'
import { aiManagementApi, assignable, releasable, batchChunks, canSkipModelDescription, isAiStageRunning, preAnnotationAction } from '../services/aiManagementApi'
import { nodeLabels } from '../utils/node'
export type VideoBatchAction = 'assign' | 'release' | 'skip'
export function VideoBatchModal({ projectId, ids, action, single = false, onClose, onChanged }: { projectId: string; ids: string[]; action: VideoBatchAction; single?: boolean; onClose: () => void; onChanged: (message: string, ids: string[]) => void }) {
  const [data, setData] = useState<{ videos: VideoListItem[]; members: NodeMembers }>()
  const [error, setError] = useState('')
  const [reload, setReload] = useState(0)
  const [busy, setBusy] = useState(false)
  const busyRef = useRef(false)
  const [progress, setProgress] = useState(0)
  const [result, setResult] = useState<string[]>([])
  const [assignees, setAssignees] = useState<Partial<Record<TaskNode, string>>>({})
  const [reason, setReason] = useState('')
  useEffect(() => {
    const controller = new AbortController()
    const selected = new Set(ids)
    Promise.all([collectProjectVideos(projectId, {}, controller.signal, () => undefined), action === 'assign' ? annotationDataApi.nodeMembers(projectId, controller.signal) : Promise.resolve({})]).then(([videos, members]) => {
      if (controller.signal.aborted) return
      setData({ videos: videos.filter((video) => selected.has(video.id)), members })
    }).catch((failure) => { if (!controller.signal.aborted) setError(failure instanceof Error ? failure.message : '加载失败') })
    return () => controller.abort()
  }, [projectId, ids, action, reload])
  const batchSkip = action === 'skip' && !single
  const eligible = data?.videos.filter((video) => {
    if (action === 'assign') return assignable(video)
    if (action === 'release') return releasable(video)
    return Boolean(preAnnotationAction(video)) || (batchSkip && canSkipModelDescription(video))
  }) || []
  const skipped = ids.length - eligible.length
  const preAnnotations = batchSkip ? eligible.filter((video) => preAnnotationAction(video) === 'skip') : []
  const advancing = action === 'skip' ? eligible.filter((video) => preAnnotationAction(video) === 'advance') : []
  const runningCount = action === 'skip' && data ? data.videos.filter(isAiStageRunning).length : 0
  const descriptions = batchSkip ? eligible.filter((video) => video.stage === 'model_description') : []
  const skipCount = preAnnotations.length + descriptions.length
  const otherExcluded = skipped - runningCount
  const singleAdvance = action === 'skip' && single && advancing.length === 1
  const groups = (Object.keys(nodeLabels) as TaskNode[]).map((node) => ({ node, videos: eligible.filter((video) => video.currentNode === node) })).filter((group) => group.videos.length)
  const assignments = action === 'assign' ? groups.flatMap(({ node, videos }) => {
    const assignee = data?.members[node]?.find((user) => user.id === assignees[node])
    if (!assignee) return []
    return videos.map((video) => ({ videoId: video.id, node, assigneeId: assignee.id }))
  }) : []
  const ready = Boolean(data && !busy && !result.length && (action === 'assign' ? assignments.length : eligible.length) && (action !== 'skip' || !single || reason.length <= 500))
  async function submit() {
    if (!ready || busyRef.current || !data) return
    busyRef.current = true; setBusy(true); setError(''); setResult([])
    const lines: string[] = [], succeeded = new Set<string>()
    try {
      if (action === 'release' && single) {
        await annotationDataApi.releaseVideo(projectId, eligible[0].id); succeeded.add(eligible[0].id); lines.push('释放成功')
      } else if (action === 'assign' || action === 'release') {
        let success = 0
        let skippedCount = ids.length - (action === 'assign' ? assignments.length : eligible.length)
        const batches = action === 'assign'
          ? batchChunks(assignments).map((items) => ({ action: 'assign' as const, items }))
          : batchChunks(eligible.map((video) => video.id)).map((items) => ({ action: 'release' as const, items }))
        for (const batch of batches) {
          const response = batch.action === 'assign'
            ? await aiManagementApi.assign(projectId, batch.items)
            : await aiManagementApi.release(projectId, batch.items)
          // A 200 response may include per-item failures. Never report whole-batch success.
          for (const item of response.items) {
            if (batch.action === 'assign' ? item.success : item.released) { success++; succeeded.add(String(item.video_id)) }
            else { skippedCount++; if (item.message) lines.push(`数据 #${item.video_id}：${item.message}`) }
          }
          setProgress((value) => value + batch.items.length)
        }
        lines.unshift(`已${action === 'assign' ? '分配' : '释放'} ${success} 条，跳过 ${skippedCount} 条`)
      } else if (action === 'skip') {
        if (single) {
          const video = eligible[0]
          if (preAnnotationAction(video) === 'advance') await aiManagementApi.advancePreAnnotation(projectId, video.id, reason)
          else await aiManagementApi.skipPreAnnotation(projectId, video.id, reason)
          succeeded.add(video.id); setProgress(1)
        } else {
          const stages = [
            { videos: preAnnotations, submitBatch: aiManagementApi.skipPreAnnotations },
            { videos: descriptions, submitBatch: aiManagementApi.skipModelDescriptions },
          ]
          for (const { videos, submitBatch } of stages) {
            for (const chunk of batchChunks(videos)) {
              const batchIds = chunk.map((video) => video.id)
              const response = await submitBatch(projectId, batchIds)
              const results = new Map(response.items.map((item) => [String(item.video_id), item]))
              for (const id of batchIds) {
                const item = results.get(id)
                if (item?.ok === true) succeeded.add(id)
                else lines.push(`数据 #${id}：${item?.message || item?.code || '接口未确认跳过成功'}`)
              }
              setProgress((value) => value + chunk.length)
            }
          }
          // There is no batch advance endpoint. Preserve failed records via single advance calls.
          for (const video of advancing) {
            try { await aiManagementApi.advancePreAnnotation(projectId, video.id); succeeded.add(video.id) }
            catch (failure) {
              const status = (failure as { status?: number }).status
              if (status !== 400 && status !== 404 && status !== 409) throw failure
              lines.push(`数据 #${video.id}：${failure instanceof Error ? failure.message : '放行失败'}`)
            }
            setProgress((value) => value + 1)
          }
        }
        lines.unshift(single ? singleAdvance ? '放行成功' : '跳过成功' : `已跳过或放行 ${succeeded.size} 条，失败 ${eligible.length - succeeded.size} 条，未提交 ${skipped} 条`)
      }
      setResult(lines)
      onChanged(single && !lines.some((line) => line.includes('跳过 1')) ? action === 'release' ? '释放成功' : action === 'skip' ? lines[0] : '分配成功' : lines[0], [...succeeded])
      if (single) onClose()
    } catch (failure) {
      const message = failure instanceof Error ? failure.message : '操作失败'
      setError(`${message}。已停止后续请求，请刷新核对已提交数据后重新选择。`)
      setResult([`已确认成功 ${succeeded.size} 条，本次执行未全部完成`, ...lines])
      onChanged('操作未全部完成，请查看弹窗详情', [...succeeded])
    } finally { busyRef.current = false; setBusy(false) }
  }
  const title = action === 'assign' ? '批量指定处理人' : action === 'release' ? single ? '确认释放' : '批量释放' : single ? singleAdvance ? '确认失败放行' : '确认跳过 AI 预处理' : '确认批量跳过'
  const skipLabel = advancing.length && !skipCount ? '确认放行' : single ? '确认跳过' : '跳过'
  return <Modal title={title} onClose={() => { if (!busyRef.current) onClose() }} footer={<><button className="secondary-button" type="button" disabled={busy} onClick={onClose}>{result.length ? '关闭' : '取消'}</button>{!result.length && <button className="primary-button" type="button" disabled={!ready} onClick={() => void submit()}>{busy ? '提交中…' : action === 'assign' ? '分配' : action === 'release' ? '释放' : skipLabel}</button>}</>}>
    <div className="video-batch-form">
    {!batchSkip && <p>已选择 {ids.length} 条数据</p>}
    {!data && !error && <p>正在加载所选数据…</p>}
    {error && <p className="inline-error" role="alert">{error}{!data && <button type="button" onClick={() => { setError(''); setReload((value) => value + 1) }}>重新加载</button>}</p>}
    {data && (action === 'assign' || action === 'release') && <>
      {skipped > 0 && <p>已跳过 {skipped} 条不符合{action === 'assign' ? '分配' : '释放'}条件的数据。</p>}
      {!eligible.length && <p>没有符合条件的数据。</p>}
      {action === 'release' && eligible.length > 0 && <>
        <p>{single ? `确认释放“${eligible[0].filename}”？` : `确认释放 ${eligible.length} 条数据？`}释放后返回当前节点的待分配池。</p>
        <p>释放会删除未提交的人工草稿。</p>
      </>}
    </>}
    {data && action === 'assign' && groups.map(({ node, videos }) => {
      const assigneeId = assignees[node] || ''
      const options = (data.members[node] || []).map((user) => ({ id: user.id, name: `${user.name}${user.teamName ? ` · ${user.teamName}` : ''}` }))
      if (assigneeId) options.unshift({ id: '', name: '清除选择' })
      return <label key={node}>
        <span>{nodeLabels[node]} · 待分配 {videos.length} 条</span>
        <SearchableSelect
          label={`${nodeLabels[node]}处理人`}
          disabled={busy || Boolean(result.length)}
          value={assigneeId}
          placeholder="请选择处理人"
          emptyText="当前节点暂无可分配人员"
          options={options}
          onChange={(id) => setAssignees((old) => ({ ...old, [node]: id }))}
        />
      </label>
    })}
    {action === 'skip' && data && !result.length && <>
      {single && eligible.length > 0 && <p>确认{singleAdvance ? '放行' : '跳过 AI 预处理'}“{eligible[0].filename}”？</p>}
      {batchSkip && <>
        <p>已选择 {ids.length} 条数据，可跳过 {skipCount} 条。</p>
        {preAnnotations.length > 0 && <p>AI 预处理：{preAnnotations.length} 条</p>}
        {descriptions.length > 0 && <p>AI 描述：{descriptions.length} 条</p>}
      </>}
      {runningCount > 0 && <p>{skipCount > 0 && '另外 '}{runningCount} 条正在执行，无法跳过。</p>}
      {otherExcluded > 0 && <p>{otherExcluded} 条数据不符合跳过条件，无法提交。</p>}
      {advancing.length > 0 && <p>{advancing.length} 条失败或已取消的任务将放行，保留原失败记录。</p>}
      {single && eligible.length > 0 && <p>确认后进入人工标注，不生成 AI 草稿。</p>}
      {single && eligible.length > 0 && <label><span>{singleAdvance ? '放行' : '跳过'}原因（选填）</span><textarea aria-label="跳过或放行原因" value={reason} maxLength={500} disabled={busy} placeholder="最多 500 字" onChange={(event) => setReason(event.target.value)} /></label>}
    </>}
    {busy && <p>已处理 {progress} 条请求数据，请勿重复提交。</p>}{result.length > 0 && <div role="status">{result.map((line, index) => <p key={index}>{line}</p>)}</div>}</div>
  </Modal>
}
