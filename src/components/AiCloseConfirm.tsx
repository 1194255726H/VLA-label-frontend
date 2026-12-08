import { Modal } from './Modal'
export function AiCloseConfirm({ scope, busy, error = '', onClose, onConfirm }: { scope: string; busy: boolean; error?: string; onClose: () => void; onConfirm: () => void }) {
  return <Modal title="确认关闭 AI 功能" onClose={() => { if (!busy) onClose() }} footer={<><button type="button" className="secondary-button" disabled={busy} onClick={onClose}>取消</button><button type="button" className="primary-button" disabled={busy} onClick={onConfirm}>{busy ? '保存中…' : '关闭并保存'}</button></>}><p>关闭后，该{scope}下排队及等待重试的任务将跳过本次关闭的 AI 环节，相关加急暂停生效。正在执行的任务继续执行。</p><p>已经跳过的任务不会因重新开启而恢复。</p>{error && <p className="inline-error" role="alert">{error}</p>}</Modal>
}
