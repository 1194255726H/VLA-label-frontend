import { aiFeatures, aiLabels } from '../services/aiManagementApi'
export function AiFeatureFields({ preAnnotation = true, modelDescription = true, onChange }: { preAnnotation?: boolean; modelDescription?: boolean; onChange: (pre: boolean, model: boolean) => void }) {
  return <fieldset className="ai-feature-fields wide"><legend>启用 AI 功能</legend>{aiFeatures.map((feature) => <label key={feature}><input type="checkbox" checked={feature === 'pre_annotation' ? preAnnotation : modelDescription} onChange={(event) => onChange(feature === 'pre_annotation' ? event.target.checked : preAnnotation, feature === 'model_description' ? event.target.checked : modelDescription)} />{aiLabels[feature]}</label>)}</fieldset>
}
