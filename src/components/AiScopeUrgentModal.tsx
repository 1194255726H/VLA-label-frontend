import { useEffect, useRef, useState } from 'react'
import { Modal } from './Modal'
import { aiFeatures, aiLabels, aiManagementApi, aiEnabled, aiBlockedReason, type AiFeature, type AiScope, type AiSwitches } from '../services/aiManagementApi'

export function AiScopeUrgentModal({ name, scope, onClose, onSaved }: { name: string; scope: AiScope; onClose: () => void; onSaved: (message: string) => void }) {
  const [switches, setSwitches] = useState<AiSwitches>()
  const [cancel, setCancel] = useState(false)
  const [features, setFeatures] = useState<AiFeature[]>([])
  const [error, setError] = useState('')
  const [reload, setReload] = useState(0)
  const [busy, setBusy] = useState(false)
  const busyRef = useRef(false)
  useEffect(() => {
    const controller = new AbortController()
    aiManagementApi.switches({ kind: scope.kind, id: scope.id }, controller.signal).then((data) => { if (!controller.signal.aborted) setSwitches(data) }).catch((failure) => { if (!controller.signal.aborted) setError(failure instanceof Error ? failure.message : '加载 AI 开关失败') })
    return () => controller.abort()
  }, [scope.kind, scope.id, reload])
  const enabled = (feature: AiFeature) => Boolean(switches && (scope.kind === 'products' ? switches[`${feature}_enabled`] : aiEnabled(switches, feature)))
  const canSave = Boolean(switches && features.length && !busy && features.every((feature) => cancel || enabled(feature)))
  function changeTab(value: boolean) { setCancel(value); setFeatures([]); setError('') }
  async function save() {
    if (!canSave || busyRef.current) return
    busyRef.current = true; setBusy(true); setError('')
    try {
      const response = await aiManagementApi.urgent(scope, features, cancel)
      const lines = features.map((feature) => {
        const counts = response[feature]
        if (!counts) throw new Error('接口未返回该环节的处理计数，请刷新后核对')
        return cancel ? `${aiLabels[feature]}：取消加急 ${counts.cleared ?? 0} 条，原未加急 ${counts.not_urgent ?? 0} 条` : `${aiLabels[feature]}：新加急 ${counts.marked ?? 0} 条，已加急 ${counts.already_urgent ?? 0} 条`
      })
      onSaved(`保存成功；${lines.join('；')}`)
    } catch (failure) { setError(failure instanceof Error ? failure.message : '保存失败') }
    finally { busyRef.current = false; setBusy(false) }
  }
  return <Modal title="加急设置" onClose={() => { if (!busyRef.current) onClose() }} footer={<><button className="secondary-button" type="button" disabled={busy} onClick={onClose}>取消</button><button className="primary-button" type="button" disabled={!canSave} onClick={() => void save()}>{busy ? '保存中…' : '保存'}</button></>}>
    <div className="video-batch-form"><p>{name}</p><div className="status-segments"><button type="button" disabled={busy} className={!cancel ? 'active' : ''} onClick={() => changeTab(false)}>加急</button><button type="button" disabled={busy} className={cancel ? 'active' : ''} onClick={() => changeTab(true)}>取消加急</button></div>
      {!switches && !error && <p>正在加载 AI 开关…</p>}
      <div className="ai-feature-fields">{aiFeatures.map((feature) => <label key={feature} title={!cancel && switches && !enabled(feature) ? scope.kind === 'products' ? '生产项目已关闭该 AI 功能' : aiBlockedReason(switches, feature) : undefined}><input type="checkbox" checked={features.includes(feature)} disabled={busy || !switches || (!cancel && !enabled(feature))} onChange={(event) => setFeatures((old) => event.target.checked ? [...old, feature] : old.filter((item) => item !== feature))} />{aiLabels[feature]}</label>)}</div>
      <p>对{scope.kind === 'products' ? '旗下所有数据集' : '本数据集'}当前排队中的任务执行{cancel ? '取消加急' : '加急'}。不改变未来任务的默认设置，正在执行的任务继续执行。</p>
      {error && <p className="inline-error" role="alert">{error}{!switches && <button type="button" onClick={() => { setError(''); setReload((value) => value + 1) }}>重新加载</button>}</p>}
    </div>
  </Modal>
}
