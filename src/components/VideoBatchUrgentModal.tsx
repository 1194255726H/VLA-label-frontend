import { useState } from 'react'
import { Modal } from './Modal'
import { aiFeatures, aiLabels, type AiFeature } from '../services/aiManagementApi'

export function VideoBatchUrgentModal({ cancel, count, onClose, onConfirm }: {
  cancel: boolean
  count: number
  onClose: () => void
  onConfirm: (features: AiFeature[]) => void
}) {
  const [selected, setSelected] = useState<AiFeature[]>([])
  const title = cancel ? '批量取消加急' : '批量加急'

  return <Modal title={title} onClose={onClose} footer={<>
    <button className="secondary-button" type="button" onClick={onClose}>取消</button>
    <button className="primary-button" type="button" disabled={!selected.length} onClick={() => onConfirm(aiFeatures.filter((feature) => selected.includes(feature)))}>确认{cancel ? '取消加急' : '加急'}</button>
  </>}>
    <div className="video-batch-form">
      <p>已选择 {count} 条数据，请勾选要{cancel ? '取消加急' : '加急'}的 AI 环节。</p>
      <div className="ai-urgent-options">
        {aiFeatures.map((feature) => <label key={feature}>
          <input type="checkbox" checked={selected.includes(feature)} onChange={(event) => {
            const checked = event.target.checked
            setSelected((current) => checked ? [...current, feature] : current.filter((item) => item !== feature))
          }} />
          {aiLabels[feature]}
        </label>)}
      </div>
    </div>
  </Modal>
}
