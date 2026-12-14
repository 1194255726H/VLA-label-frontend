import { useEffect, useRef, useState } from 'react'
import { Modal } from './Modal'
import { aiFeatures, aiLabels, aiManagementApi, type AiScope, type AiUrgentSwitches } from '../services/aiManagementApi'

export function AiScopeUrgentModal({ name, scope: { kind, id }, onClose, onSaved }: {
  name: string
  scope: AiScope
  onClose: () => void
  onSaved: (switches: AiUrgentSwitches) => void | Promise<void>
}) {
  const [saved, setSaved] = useState<AiUrgentSwitches>()
  const [switches, setSwitches] = useState<AiUrgentSwitches>()
  const [reload, setReload] = useState(0)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const busyRef = useRef(false)
  const changed = saved && switches && (
    switches.pre_annotation_urgent_enabled !== saved.pre_annotation_urgent_enabled
    || switches.model_description_urgent_enabled !== saved.model_description_urgent_enabled
  )

  useEffect(() => {
    const controller = new AbortController()
    aiManagementApi.urgentSwitches({ kind, id }, controller.signal).then((value) => {
      if (controller.signal.aborted) return
      setSaved(value)
      setSwitches(value)
    }).catch((failure) => {
      if (controller.signal.aborted) return
      setError(failure instanceof Error ? failure.message : '加急设置加载失败')
    })
    return () => controller.abort()
  }, [kind, id, reload])

  async function save() {
    if (!switches || !changed || busyRef.current) return
    busyRef.current = true
    setBusy(true)
    setError('')
    try {
      const confirmed = await aiManagementApi.updateUrgentSwitches({ kind, id }, switches)
      await onSaved(confirmed)
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : '加急开关保存失败')
    } finally {
      busyRef.current = false
      setBusy(false)
    }
  }

  return <Modal title="加急设置" onClose={() => { if (!busyRef.current) onClose() }} footer={<>
    <button className="secondary-button" type="button" disabled={busy} onClick={onClose}>取消</button>
    <button className="primary-button" type="button" disabled={busy || !changed} onClick={() => void save()}>{busy ? '保存中…' : '保存'}</button>
  </>}>
    <div className="video-batch-form">
      <p>{name}</p>
      {!switches && !error && <p role="status">正在读取加急设置…</p>}
      {switches && <div className="ai-urgent-options">
        {aiFeatures.map((feature) => {
          const key = `${feature}_urgent_enabled` as const
          return <label key={feature}>
            <input type="checkbox" checked={switches[key]} disabled={busy} onChange={(event) => {
              const checked = event.target.checked
              setSwitches({ ...switches, [key]: checked })
            }} />
            {aiLabels[feature]}
          </label>
        })}
      </div>}
      {error && <p className="inline-error" role="alert">{error}
        {!switches && <button type="button" onClick={() => { setError(''); setReload((value) => value + 1) }}>重新加载</button>}
      </p>}
    </div>
  </Modal>
}
