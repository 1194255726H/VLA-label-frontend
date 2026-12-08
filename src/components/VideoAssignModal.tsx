import { useEffect, useRef, useState } from 'react'
import { annotationDataApi, type NodeAssignableUser } from '../services/annotationDataApi'
import { nodeLabels } from '../utils/node'
import type { VideoListItem } from '../types/api'
import { Modal } from './Modal'
import { SearchableSelect } from './SearchableSelect'

export function VideoAssignModal({ projectId, video, onClose, onAssigned, onStale }: { projectId: string; video: VideoListItem; onClose: () => void; onAssigned: () => void; onStale: (message: string) => void }) {
  const [users, setUsers] = useState<NodeAssignableUser[]>([])
  const [assigneeId, setAssigneeId] = useState('')
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [loadError, setLoadError] = useState('')
  const [error, setError] = useState('')
  const [reload, setReload] = useState(0)
  const busyRef = useRef(false)
  const datasetId = video.projectId || projectId
  const node = video.currentNode
  const valid = users.some((user) => user.id === assigneeId)
  useEffect(() => {
    const controller = new AbortController()
    annotationDataApi.nodeMembers(datasetId, controller.signal).then((members) => {
      if (controller.signal.aborted) return
      setUsers(members[node] || []); setLoading(false)
    }).catch((failure) => {
      if (controller.signal.aborted) return
      setLoadError(failure instanceof Error ? failure.message : '加载处理人失败'); setLoading(false)
    })
    return () => controller.abort()
  }, [datasetId, node, reload])
  async function submit() {
    if (busyRef.current || loading || loadError || !valid) return
    busyRef.current = true; setBusy(true); setError('')
    try { await annotationDataApi.assignVideo(datasetId, video.id, assigneeId, node); onAssigned() }
    catch (failure) { setError(failure instanceof Error ? failure.message : '分配失败'); if ((failure as { code?: string }).code === 'video_node_mismatch') onStale(failure instanceof Error ? failure.message : '节点已变更，请按刷新后的节点重新分配') }
    finally { busyRef.current = false; setBusy(false) }
  }
  return <Modal title="指定处理人" onClose={() => { if (!busyRef.current) onClose() }} footer={<><button className="secondary-button" type="button" disabled={busy} onClick={onClose}>取消</button><button className="primary-button" type="button" disabled={loading || busy || Boolean(loadError) || !valid} onClick={() => void submit()}>{busy ? '分配中…' : '分配'}</button></>}>
    <div className="video-assign-form"><p>数据：{video.filename}</p><p>当前节点：{nodeLabels[node] || '-'}</p><label><span>处理人 <b>*</b></span><SearchableSelect label="处理人" required loading={loading} disabled={busy || Boolean(loadError)} value={assigneeId} placeholder="请选择处理人" emptyText="当前节点暂无可分配人员" options={users.map((user) => ({ id: user.id, name: `${user.name}${user.username && user.username !== user.name ? `（${user.username}）` : ''}${user.teamName ? ` · ${user.teamName}` : ''}` }))} onChange={(id) => { setAssigneeId(id); setError('') }} /></label>
    {loadError && <p className="inline-error" role="alert">{loadError} <button type="button" onClick={() => { setLoading(true); setLoadError(''); setUsers([]); setAssigneeId(''); setReload((value) => value + 1) }}>重试</button></p>}
    {!loading && !loadError && !users.length && <p className="video-assign-empty">当前节点暂无可分配人员</p>}
    {error && <p className="inline-error" role="alert">{error}</p>}</div>
  </Modal>
}
