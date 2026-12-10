import { useEffect, useRef, useState } from 'react'
import type { TaskNode, VideoListItem } from '../types/api'
import { Modal } from './Modal'
import { SearchableSelect } from './SearchableSelect'
import { annotationDataApi, type NodeMembers } from '../services/annotationDataApi'
import { collectProjectVideos } from '../services/projectVideoQuery'
import { aiFeatures, aiLabels, aiManagementApi, aiEnabled, aiBlockedReason, assignable, releasable, queued, urgentAt, batchChunks, preAnnotationAction, type AiFeature, type AiSwitches } from '../services/aiManagementApi'
import { nodeLabels } from '../utils/node'
export type VideoBatchAction = 'assign' | 'release' | 'urgent' | 'skip'
export function VideoBatchModal({ projectId, ids, action, single = false, onClose, onChanged }: { projectId: string; ids: string[]; action: VideoBatchAction; single?: boolean; onClose: () => void; onChanged: (message: string, ids: string[]) => void }) {
  const [data, setData] = useState<{ videos: VideoListItem[]; members: NodeMembers; switches?: AiSwitches }>()
  const [error, setError] = useState('')
  const [reload, setReload] = useState(0)
  const [busy, setBusy] = useState(false)
  const busyRef = useRef(false)
  const [progress, setProgress] = useState(0)
  const [result, setResult] = useState<string[]>([])
  const [assignees, setAssignees] = useState<Partial<Record<TaskNode, string>>>({})
  const [cancelUrgent, setCancelUrgent] = useState(false)
  const [features, setFeatures] = useState<AiFeature[]>([])
  const [initialFeatures, setInitialFeatures] = useState<AiFeature[]>([])
  const [reason, setReason] = useState('')
  useEffect(() => {
    const controller = new AbortController()
    const selected = new Set(ids)
    Promise.all([collectProjectVideos(projectId, {}, controller.signal, () => undefined), action === 'assign' ? annotationDataApi.nodeMembers(projectId, controller.signal) : Promise.resolve({}), action === 'urgent' ? aiManagementApi.switches({ kind: 'projects', id: projectId }, controller.signal) : Promise.resolve(undefined)]).then(([videos, members, switches]) => {
      if (controller.signal.aborted) return
      const selectedVideos = videos.filter((video) => selected.has(video.id))
      setData({ videos: selectedVideos, members, switches })
      if (single && action === 'urgent') { const initial = aiFeatures.filter((feature) => selectedVideos.some((video) => urgentAt(video, feature))); setFeatures(initial); setInitialFeatures(initial) }
    }).catch((failure) => { if (!controller.signal.aborted) setError(failure instanceof Error ? failure.message : '加载失败') })
    return () => controller.abort()
  }, [projectId, ids, action, reload, single])
  const eligible = data?.videos.filter(action === 'assign' ? assignable : action === 'release' ? releasable : action === 'skip' ? (video) => Boolean(preAnnotationAction(video)) : () => true) || []
  const skipped = ids.length - eligible.length
  const advancing = eligible.filter((video) => preAnnotationAction(video) === 'advance')
  const singleAdvance = action === 'skip' && single && advancing.length === 1
  const groups = (Object.keys(nodeLabels) as TaskNode[]).map((node) => ({ node, videos: eligible.filter((video) => video.currentNode === node) })).filter((group) => group.videos.length)
  const assignments = action === 'assign' ? groups.flatMap(({ node, videos }) => {
    const assignee = data?.members[node]?.find((user) => user.id === assignees[node])
    if (!assignee) return []
    return videos.map((video) => ({ videoId: video.id, node, assigneeId: assignee.id }))
  }) : []
  function urgencyCandidates(feature: AiFeature, cancel: boolean) { return data?.videos.filter((video) => cancel ? Boolean(urgentAt(video, feature)) : Boolean(data.switches && aiEnabled(data.switches, feature)) && queued(video, feature) && !urgentAt(video, feature)) || [] }
  const urgencyChanges = single ? aiFeatures.filter((feature) => features.includes(feature) !== initialFeatures.includes(feature)) : features
  const ready = Boolean(data && !busy && !result.length && (action === 'assign' ? assignments.length : action === 'release' ? eligible.length : action === 'urgent' ? urgencyChanges.some((feature) => urgencyCandidates(feature, single ? !features.includes(feature) : cancelUrgent).length) : action === 'skip' ? eligible.length && reason.length <= 500 : false))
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
        let failed = 0
        const failures: string[] = []
        if (single) {
          const video = eligible[0]
          if (preAnnotationAction(video) === 'advance') await aiManagementApi.advancePreAnnotation(projectId, video.id, reason)
          else await aiManagementApi.skipPreAnnotation(projectId, video.id, reason)
          succeeded.add(video.id); setProgress(1)
        } else {
          const skipping = eligible.filter((video) => preAnnotationAction(video) === 'skip')
          for (const chunk of batchChunks(skipping)) {
            const response = await aiManagementApi.skipPreAnnotations(projectId, chunk.map((video) => video.id), reason)
            for (const item of response.items) {
              if (item.ok === true) succeeded.add(String(item.video_id))
              else { failed++; failures.push(`数据 #${item.video_id}：${item.message || item.code || '跳过失败'}`) }
            }
            setProgress((value) => value + chunk.length)
          }
          // There is no batch advance endpoint. Preserve failed records via single advance calls.
          for (const video of advancing) {
            try { await aiManagementApi.advancePreAnnotation(projectId, video.id, reason); succeeded.add(video.id) }
            catch (failure) {
              const status = (failure as { status?: number }).status
              if (status !== 400 && status !== 404 && status !== 409) throw failure
              failed++; failures.push(`数据 #${video.id}：${failure instanceof Error ? failure.message : '放行失败'}`)
            }
            setProgress((value) => value + 1)
          }
        }
        lines.push(single ? singleAdvance ? '放行成功' : '跳过成功' : `已跳过或放行 ${succeeded.size} 条，失败 ${failed} 条，跳过 ${skipped} 条不符合条件的数据`, ...failures)
      } else if (action === 'urgent') {
        for (const feature of urgencyChanges) {
          const cancel = single ? !features.includes(feature) : cancelUrgent
          let changed = 0, unchanged = 0, skippedCount = 0
          for (const chunk of batchChunks(ids)) {
            const response = await aiManagementApi.urgent({ kind: 'projects', id: projectId }, [feature], cancel, chunk)
            const counts = response[feature]
            if (!counts) throw new Error('接口未返回该环节的处理计数，请刷新后核对')
            changed += counts.marked ?? counts.cleared ?? 0; unchanged += counts.already_urgent ?? counts.not_urgent ?? 0; skippedCount += counts.skipped ?? 0
            setProgress((value) => value + chunk.length)
          }
          lines.push(`${aiLabels[feature]}：${cancel ? '取消加急' : '加急'} ${changed} 条，${cancel ? '未加急' : '已加急'} ${unchanged} 条，跳过 ${skippedCount} 条`)
        }
      }
      setResult(lines)
      onChanged(single && !lines.some((line) => line.includes('跳过 1')) ? action === 'release' ? '释放成功' : action === 'urgent' ? '保存成功' : action === 'skip' ? lines[0] : '分配成功' : lines[0], [...succeeded])
      if (single) onClose()
    } catch (failure) {
      const message = failure instanceof Error ? failure.message : '操作失败'
      setError(`${message}。已停止后续请求，请刷新核对已提交数据后重新选择。`)
      setResult(lines.length ? lines : [`已确认成功 ${succeeded.size} 条，本次执行未全部完成`])
      onChanged('操作未全部完成，请查看弹窗详情', [...succeeded])
    } finally { busyRef.current = false; setBusy(false) }
  }
  const title = action === 'assign' ? '批量指定处理人' : action === 'release' ? single ? '确认释放' : '批量释放' : action === 'skip' ? single ? singleAdvance ? '确认失败放行' : '确认跳过 AI 预处理' : '批量跳过 AI 预处理' : single ? '加急设置' : '批量加急设置'
  return <Modal title={title} onClose={() => { if (!busyRef.current) onClose() }} footer={<><button className="secondary-button" type="button" disabled={busy} onClick={onClose}>{result.length ? '关闭' : '取消'}</button>{!result.length && <button className="primary-button" type="button" disabled={!ready} onClick={() => void submit()}>{busy ? '提交中…' : action === 'assign' ? '分配' : action === 'release' ? '释放' : action === 'skip' ? singleAdvance ? '确认放行' : '确认跳过' : '保存'}</button>}</>}>
    <div className="video-batch-form"><p>已选择 {ids.length} 条数据</p>{!data && !error && <p>正在加载所选数据…</p>}
    {error && <p className="inline-error" role="alert">{error}{!data && <button type="button" onClick={() => { setError(''); setReload((value) => value + 1) }}>重新加载</button>}</p>}
    {data && (action === 'assign' || action === 'release') && <>{skipped > 0 && <p>已跳过 {skipped} 条不符合{action === 'assign' ? '分配' : '释放'}条件的数据。</p>}{!eligible.length && <p>没有符合条件的数据。</p>}{action === 'release' && <p>{single ? `确认释放“${eligible[0]?.filename || data.videos[0]?.filename || ''}”？` : `确认释放 ${eligible.length} 条数据？`}释放后返回当前节点的待分配池。</p>}</>}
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
    {data && action === 'urgent' && <>{!single && <div className="status-segments"><button type="button" disabled={busy || Boolean(result.length)} className={!cancelUrgent ? 'active' : ''} onClick={() => { setCancelUrgent(false); setFeatures([]) }}>加急</button><button type="button" disabled={busy || Boolean(result.length)} className={cancelUrgent ? 'active' : ''} onClick={() => { setCancelUrgent(true); setFeatures([]) }}>取消加急</button></div>}<div className="ai-feature-fields">{aiFeatures.map((feature) => {
      const checked = features.includes(feature), cancel = single ? initialFeatures.includes(feature) : cancelUrgent, count = urgencyCandidates(feature, cancel).length
      return <label key={feature} title={!cancel && data.switches && !aiEnabled(data.switches, feature) ? aiBlockedReason(data.switches, feature) : undefined}><input type="checkbox" checked={checked} disabled={busy || Boolean(result.length) || (!checked && !count)} onChange={(event) => setFeatures((old) => event.target.checked ? [...old, feature] : old.filter((item) => item !== feature))} />{aiLabels[feature]}{single ? '加急' : ''}{(single || checked) && <small> · 可{cancel ? '取消' : '加急'} {count} 条</small>}</label>
    })}</div><p>仅排队中、等待重试的当前 AI 任务可新增加急；已有加急可取消。</p></>}
    {action === 'skip' && data && <>
      <p>{single ? `确认${singleAdvance ? '放行' : '跳过 AI 预处理'}“${eligible[0]?.filename || data.videos[0]?.filename || ''}”？` : `可跳过 ${eligible.length - advancing.length} 条，可失败放行 ${advancing.length} 条；已跳过 ${skipped} 条不符合条件的数据。`}</p>
      <p>确认后进入人工标注，不生成 AI 草稿。运行中的预标注将尝试取消外部任务；失败或已取消的数据通过失败放行保留原失败记录。</p>
      {data.videos.some((video) => video.stage === 'model_description') && <p className="inline-error">AI 描述暂无单条或批量跳过接口，这部分数据不会提交。</p>}
      <label><span>{singleAdvance ? '放行' : '跳过'}原因（选填）</span><textarea aria-label="跳过或放行原因" value={reason} maxLength={500} disabled={busy || Boolean(result.length)} placeholder="最多 500 字" onChange={(event) => setReason(event.target.value)} /></label>
    </>}
    {busy && <p>已处理 {progress} 条请求数据，请勿重复提交。</p>}{result.length > 0 && <div role="status">{result.map((line, index) => <p key={index}>{line}</p>)}</div>}</div>
  </Modal>
}
