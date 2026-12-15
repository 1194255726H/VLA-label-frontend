import { useEffect, useRef, useState } from 'react'
import { Modal } from './Modal'
import { aiFeatures, aiLabels, aiManagementApi, type AiFeature, type AiScope, type AiSwitches, type AiUrgentSwitches } from '../services/aiManagementApi'

function canEnableUrgency(kind: AiScope['kind'], ai: AiSwitches, feature: AiFeature) {
  const effective = ai[`effective_${feature}_enabled`] ?? ai.ai_switches?.[feature]?.enabled ?? (kind === 'products')
  return ai[`${feature}_enabled`] === true && effective === true
}

export function AiScopeUrgentModal({ name, scope: { kind, id }, onClose, onSaved }: {
  name: string
  scope: AiScope
  onClose: () => void
  onSaved: (switches: AiUrgentSwitches) => void | Promise<void>
}) {
  const [saved, setSaved] = useState<AiUrgentSwitches>()
  const [ai, setAi] = useState<AiSwitches>()
  const [switches, setSwitches] = useState<AiUrgentSwitches>()
  const [reload, setReload] = useState(0)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const busyRef = useRef(false)
  const changedFeatures = aiFeatures.filter((feature) => {
    const key = `${feature}_urgent_enabled` as const
    return saved && switches && switches[key] !== saved[key]
  })

  useEffect(() => {
    const controller = new AbortController()
    const scope = { kind, id }
    Promise.all([
      aiManagementApi.urgentSwitches(scope, controller.signal),
      aiManagementApi.switches(scope, controller.signal),
    ]).then(([value, ai]) => {
      if (controller.signal.aborted) return
      setSaved(value)
      setSwitches(value)
      setAi(ai)
    }).catch((failure) => {
      if (controller.signal.aborted) return
      setError(failure instanceof Error ? failure.message : '加急设置加载失败')
    })
    return () => controller.abort()
  }, [kind, id, reload])

  async function save() {
    if (!switches || !changedFeatures.length || busyRef.current) return
    busyRef.current = true
    setBusy(true)
    setError('')
    try {
      const scope = { kind, id }
      const changes: Partial<AiUrgentSwitches> = {}
      for (const feature of changedFeatures) {
        const key = `${feature}_urgent_enabled` as const
        changes[key] = switches[key]
      }
      const enabling = changedFeatures.filter((feature) => changes[`${feature}_urgent_enabled`] === true)
      if (enabling.length) {
        const latestAi = await aiManagementApi.switches(scope)
        setAi(latestAi)
        const blocked = enabling.filter((feature) => !canEnableUrgency(kind, latestAi, feature))
        if (blocked.length) {
          const allowedSwitches = { ...switches }
          for (const feature of blocked) allowedSwitches[`${feature}_urgent_enabled`] = false
          setSwitches(allowedSwitches)
          setError(`${blocked.map((feature) => aiLabels[feature]).join('、')}当前未开启，无法加急。`)
          return
        }
      }
      const confirmed = await aiManagementApi.updateUrgentSwitches(scope, changes)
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
    <button className="primary-button" type="button" disabled={busy || !changedFeatures.length} onClick={() => void save()}>{busy ? '保存中…' : '保存'}</button>
  </>}>
    <div className="video-batch-form">
      <p>{name}</p>
      {!switches && !error && <p role="status">正在读取加急设置…</p>}
      {switches && ai && <div className="ai-urgent-options">
        {aiFeatures.map((feature) => {
          const key = `${feature}_urgent_enabled` as const
          const enabled = canEnableUrgency(kind, ai, feature)
          return <label key={feature} className={!enabled && !switches[key] ? 'unavailable' : undefined}>
            <input type="checkbox" checked={switches[key]} disabled={busy || (!enabled && !switches[key])} onChange={(event) => {
              const checked = event.target.checked
              if (checked && !enabled) return
              setSwitches({ ...switches, [key]: checked })
            }} />
            <span>{aiLabels[feature]}</span>
            {!enabled && <small>{switches[key] ? 'AI 功能未开启，可取消加急' : 'AI 功能未开启'}</small>}
          </label>
        })}
      </div>}
      {error && <p className="inline-error" role="alert">{error}
        {!switches && <button type="button" onClick={() => { setError(''); setReload((value) => value + 1) }}>重新加载</button>}
      </p>}
    </div>
  </Modal>
}
