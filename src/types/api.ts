import type { VideoCopySource } from '../utils/videoCopy'
export type ApiMode = 'mock' | 'real'

export interface User {
  id: string
  account: string
  name: string
  avatar?: string
  roles: string[]
  roleLabels: string[]
  isStaff?: boolean
  isSuperuser?: boolean
  defaultRoute: string
}

export interface SessionResponse {
  account: User
  csrfToken?: string
  defaultRoute: string
}

export interface Project {
  id: string
  productId?: string
  productName?: string
  code: string
  name: string
  batchName: string
  status: 'running' | 'paused' | 'finished'
  pendingCount: number
  claimLimit: number
  ownerId?: string
  invalidIntervalList?: InvalidIntervalSummary[]
}

export type TaskNode = 'annotation' | 'review' | 'quality' | 'acceptance'
export type TaskTab = 'pending' | 'submitted'
export type TaskStatus = 'pending' | 'processing' | 'submitted' | 'completed'
export type VideoWorkType = 'normal' | 'returned' | 'invalidated'

export interface WorkbenchTask {
  id: string
  dataId: string
  dataName: string
  node: TaskNode
  workType: VideoWorkType
  status: TaskStatus
  totalDuration: number
  selectedDuration: number
  validDuration: number
  invalidDuration: number
  unselectedDuration: number
  goalCount: number
  actionCount: number
  startedAt: string
  updatedAt: string
  submittedAt?: string
  durationText: string
  assignee: string
}

export type StorageStatus = 'available' | 'missing' | 'unchecked'

export interface VideoScene {
  id: string
  fleetSceneId: string
  code?: string
  name: string
  level: string
}

export interface VideoSupplier {
  id: string
  fleetSupplierId: string
  name: string
  code: string
  type: string
}

export type VideoStage = 'pre_annotation' | 'human_processing' | 'model_description' | 'cutting' | 'completed' | 'cancelled'
export type VideoStageStatus = 'queued' | 'running' | 'retrying' | 'succeeded' | 'failed' | 'skipped' | 'cancelled'

export interface ProjectStageStats {
  projectId: string
  total: number
  items: Array<{ stage: VideoStage; name: string; count: number }>
}

export interface VideoListItem extends VideoCopySource {
  preAnnotationUrgentAt?: string | null
  modelDescriptionUrgentAt?: string | null
  preAnnotationStatus?: VideoStageStatus | null
  modelDescriptionStatus?: VideoStageStatus | null
  cuttingStatus?: VideoStageStatus | null
  availableStats?: { duration: boolean; atomicTasks: boolean; atomicActions: boolean }
  assigned?: boolean
  isSample?: boolean
  cancelledById?: string
  cancelledByName?: string
  cancelledAt?: string
  cancelledReasons?: string[]
  invalidatedAt?: string | null
  invalidatedNode?: TaskNode
  id: string
  stage?: VideoStage
  stageStatus?: VideoStageStatus
  preAnnotationJobId?: string
  stageFailureReason?: string
  deviceId?: string
  personName?: string
  projectId: string
  projectName: string
  fleetVideoId?: string
  currentNode: TaskNode
  currentAssigneeId?: string
  currentAssigneeName?: string
  videoStatus: string
  assignmentSource: string
  sortOrder: number
  videoIndex: number
  externalVideoId?: string
  videoId?: string
  filename: string
  uri: string
  sourceUri: string
  previewUrl: string
  ossBucket: string
  ossKey: string
  duration: number
  fileSize: number
  storageStatus: StorageStatus
  storageError?: string
  storageCheckedAt?: string
  videoMeta: Record<string, unknown>
  createdAt: string
  updatedAt: string
  scene1?: VideoScene
  scene2?: VideoScene
  supplier?: VideoSupplier
  submittedNode?: string
  submittedById?: string
  submittedAt?: string
  submittedDecision?: string
  workType: VideoWorkType
  selectedDurationMs: number
  effectiveDurationMs: number
  invalidDurationMs: number
  invalidIntervalList?: InvalidIntervalSummary[]
  unselectedDurationMs: number | null
  atomicTaskCount: number
  atomicActionCount: number
}

export interface TaskPage {
  items: VideoListItem[]
  page: { pageNo: number; pageSize: number; total: number }
  pages: number
  viewMode: 'personal' | 'all-projects'
  selfClaimEnabled: boolean
}

export interface ClaimPoolItem {
  node: TaskNode
  label: string
  count: number
}

export interface WorkbenchNodeStats {
  processedCount: number
  effectiveDurationMs: number
  invalidDurationMs: number
  invalidRatePct: number
  atomicTaskCount: number
  atomicActionCount: number
  approvedCount: number
  rejectedCount: number
  invalidatedCount: number
}

export interface WorkbenchDailyStats {
  projectId: string
  scope: { type: 'user' | 'all'; userId: string | null; displayName: string | null }
  range: { startDate: string | null; endDate: string | null }
  nodes: Record<TaskNode, WorkbenchNodeStats>
  total: WorkbenchNodeStats
}

export interface WorkbenchSnapshot {
  projects: Project[]
  currentProjectId: string
  recommendedTask: VideoListItem | null
  tasks: TaskPage
  claimPool: ClaimPoolItem[]
}

export interface TaskQuery {
  projectId: string
  operatorId: string
  tab: TaskTab
  filename?: string
  currentNode?: TaskNode
  workType?: VideoWorkType
  updatedAtStart?: string
  updatedAtEnd?: string
  pageNo?: number
  pageSize?: number
  includeOverview?: boolean
}

export interface ProjectVideoQuery {
  preAnnotationStatus?: VideoStageStatus
  modelDescriptionStatus?: VideoStageStatus
  cuttingStatus?: VideoStageStatus
  workType?: 'normal' | 'returned'
  assigned?: boolean
  isSample?: boolean
  filename?: string
  personName?: string
  scene1Id?: string
  scene2Id?: string
  invalidReason?: string
  status?: string
  stage?: VideoStage
  stageStatus?: VideoStageStatus
  currentAssigneeId?: string
  createdAtStart?: string
  createdAtEnd?: string
  page?: number
  pageSize?: number
}

export interface ProjectVideoPage {
  items: VideoListItem[]
  total: number
  page: number
  pageSize: number
  pages: number
}

export interface SmsChallenge {
  challengeId: string
  expiresIn: number
}

export interface PasswordResetChallenge {
  resetToken: string
  maskedPhone: string
}

export type ProjectStatus = 'not-started' | 'running' | 'paused' | 'finished' | 'archived'

export type ProductStatus = 'not_started' | 'running' | 'paused' | 'finished'
export interface ProductAssociation { id: string; name: string; status?: string; inUse?: boolean }
export interface AiUrgentStatus {
  preAnnotationUrgentEnabled?: boolean
  modelDescriptionUrgentEnabled?: boolean
  hasUrgentPreAnnotation?: boolean
  hasUrgentModelDescription?: boolean
}

export interface Product extends AiUrgentStatus {
  preAnnotationEnabled?: boolean
  modelDescriptionEnabled?: boolean
  id: string
  name: string
  description: string
  status: ProductStatus
  ownerId: string
  ownerName: string
  teams: ProductAssociation[]
  labelLibraries: ProductAssociation[]
  operationLibraries: ProductAssociation[]
  deliveryAt: string
  annotatorCount: number
  datasetCount: number
  videoCount: number
  pendingAnnotationCount: number
  duration: number
  effectiveDurationMs: number
  invalidDurationMs: number
  unprocessedDurationMs: number
  atomicTaskCount: number
  atomicActionCount: number
  progressPercent: number
  createdAt: string
}
export interface ProductPayload {
  preAnnotationEnabled?: boolean
  modelDescriptionEnabled?: boolean
  name: string
  description: string
  deliveryAt: string
  teamIds: string[]
  ownerId: string
  labelLibraryIds: string[]
  operationLibraryIds: string[]
}
export interface ProductQuery { page: number; pageSize: number; name?: string; status?: ProductStatus; teamId?: string; ownerId?: string }

export interface ManagedProject extends AiUrgentStatus {
  preAnnotationEnabled?: boolean
  modelDescriptionEnabled?: boolean
  effectivePreAnnotationEnabled?: boolean
  effectiveModelDescriptionEnabled?: boolean
  effectivePreAnnotationUrgentEnabled?: boolean
  effectiveModelDescriptionUrgentEnabled?: boolean
  id: string
  productId?: string
  productName?: string
  supplier?: VideoSupplier | null
  fleetSupplierId?: string | null
  autoSyncTime?: string | null
  invalidIntervalList?: InvalidIntervalSummary[]
  code: string
  name: string
  desc: string
  status: ProjectStatus
  teams: string[]
  teamIds?: string[]
  memberCount: number
  dataCount: number
  pendingAnnotationCount: number
  duration?: number
  selectedDuration: number
  validDuration: number
  invalidDuration: number
  unselectedDuration: number
  goalCount: number
  actionCount: number
  currentNode?: '标注' | '质检' | '审核' | '验收'
  completionNode: '标注' | '质检' | '审核' | '验收'
  modelGenerationNode?: '标注' | '质检' | '审核' | '验收'
  progress: number
  owner: string
  ownerId?: string
  createdAt: string
  deliveryAt: string
  labelLibraryIds: string[]
  operationLibraryId: string
  operationLibraryName?: string
  assignmentStrategy?: 'manual_claim' | 'load_balance' | 'average'
  annotationGuideline?: AnnotationGuideline | null
}

export type AnnotationGuideline =
  | { type: 'link'; displayName: string; url: string }
  | { type: 'file'; displayName: string; url: string }

export interface MediaUploadResult {
  key: string
  url: string
  displayName: string
  mimeType: string
  byteSize: number
}

export interface ProjectPayload {
  preAnnotationEnabled?: boolean
  modelDescriptionEnabled?: boolean
  projectId?: string
  productId?: string
  supplierId?: string | null
  fleetSupplierId?: string | null
  name: string
  desc: string
  teams: string[]
  owner: string
  deliveryAt: string
  completionNode: ManagedProject['completionNode']
  modelGenerationNode: NonNullable<ManagedProject['modelGenerationNode']>
  assignmentStrategy: 'manual_claim' | 'load_balance' | 'average'
  labelLibraryIds: string[]
  operationLibraryId: string
  annotationGuideline: AnnotationGuideline | null
}

export interface FleetSupplierOption {
  localId: string
  fleetSupplierId: string
  name: string
  code: string
  type: string
}

export interface FleetVideoGroup {
  scene1Id: number
  scene1Name: string
  scene2Id: number
  scene2Name: string
  supplierId: number
  supplierName: string
  videoCount: number
  syncableCount: number
}

export interface FleetSyncGroup {
  scene1Id: number
  scene2Id?: number
  supplierId?: number
}

export interface FleetSyncResult {
  createdCount: number
  updatedCount: number
  skippedCount: number
  skipped: Array<{ fleetVideoId: number; filename: string; reason: string }>
}

export interface FleetVideoPreview {
  fleetVideoId: number
  filename: string
  duration: number | null
  fileSize: number | null
  ossKey: string
  ossBucket: string
  scene1Id: number
  scene1Name: string
  scene2Id: number
  scene2Name: string
  supplierId: number
  supplierName: string
  synced: boolean
}

export interface FleetVideoPreviewPage {
  items: FleetVideoPreview[]
  total: number
  page: number
  pageSize: number
  pages: number
}

export type FleetSyncStatus = 'unsynced' | 'syncing' | 'synced' | 'failed' | 'unknown'

export interface FleetManualVideo extends FleetVideoPreview {
  personName: string
  collectedAt: string
  syncStatus: FleetSyncStatus
  failureReason: string
}

export interface FleetManualQuery {
  keyword?: string
  personName?: string
  scene1Id?: string
  scene2Id?: string
  page: number
  pageSize: number
}

export interface FleetManualPage {
  items: FleetManualVideo[]
  total: number
  page: number
  pageSize: number
  pages: number
}

export interface LabelItem {
  id: string
  name: string
  code: string
  color: string
  appliesTo: 'goal' | 'action' | 'both'
  enabled: boolean
  createdAt: string
}

export interface LabelLibrary {
  id: string
  code: string
  name: string
  desc: string
  enabled: boolean
  createdAt: string
  count: number
  tags: LabelItem[]
}

export interface OperationObjectLibrary {
  id: string
  name: string
  desc: string
  createdAt: string
  objectCount: number
  pendingApprovalCount: number
}

export interface ImportValidationError {
  index: number
  code: string
  message: string
}

export interface ImportResult {
  importedCount: number
}

export interface OperationObject {
  id: string
  libraryId: string
  name: string
  alias: string
  attribute: string
  approved: boolean
  createdAt: string
}

export interface OperationObjectPage<T> {
  items: T[]
  page: number
  pageSize: number
  total: number
}

export interface Team {
  id: string
  name: string
  desc: string
  enabled: boolean
  memberCount: number
}

export interface Member {
  accountId: string
  account: string
  name: string
  email: string
  team: string
  teamId?: string
  roles: string[]
  projects: string[]
  enabled: boolean
  joinedAt: string
}

export interface ProjectDistribution {
  projectId: string
  projectName: string
  memberCount: number
  managerCount: number
  annotatorCount: number
  reviewerCount: number
  qualityCount: number
  acceptorCount: number
  teams: string[]
}

export interface TeamMembersData {
  teams: Team[]
  members: Member[]
  projects: ProjectDistribution[]
}

export interface AnnotationSegment {
  id: string
  sequence: number
  code?: string
  labelCode?: string
  parentId?: string
  type: 'goal' | 'action' | 'no_action'
  segmentType?: 'goal' | 'atomic' | 'no_action'
  startFrame: number
  endFrame: number
  labelId?: string
  labelName?: string
  color: string
  descriptionZh: string
  descriptionEn?: string
  meta?: Record<string, unknown> | null
  descriptionCandidatesZh?: string[]
  descriptionCandidatesEn?: string[]
  descriptionChoiceZh?: number
  descriptionChoiceEn?: number
  systemCode?: 'NO_ACTION'
  descriptionSource?: 'user' | 'system'
  modelDescriptionRequired?: boolean
  operationObjectIds?: string[]
  operationObjectNames?: string[]
  keyFrames?: AnnotationKeyFrame[]
  keyframeNoneConfirmed?: boolean
  nextAtomicSequence?: number
  atomicActions?: AnnotationSegment[]
}

export interface AnnotationKeyFrame {
  id: string
  sequence: number
  frame: number
  type: 'contact' | 'object_change' | 'abnormal'
  operationObjectIds: string[]
  operationObjectNames: string[]
  detail: string
}

export interface AnnotationComment {
  id: string
  sequence: number
  content: string
  frame: number
  location: string
  status: 'open' | 'addressed' | 'resolved'
  stage: TaskNode
  draft: boolean
}

export interface VideoComment {
  id: string
  videoId: string
  node: TaskNode
  sequence: number
  positionX: number
  positionY: number
  content: string
  resolved: boolean
  createdById: string
  createdByName: string
  createdAt: string
  resolvedById?: string
  resolvedAt?: string
}

export interface InvalidRange {
  id: string
  sequence: number
  startFrame: number
  endFrame: number
  reason: string
  description: string
  isSample?: boolean
}

export interface InvalidIntervalSummary {
  id: string
  reason: string
  isSample: boolean
}

export interface AnnotationResult {
  schemaVersion: 'vla-video-hierarchy@11.0.0'
  coordinateSystem: 'zero-based-frame'
  intervalConvention: 'half-open'
  frameRate: number
  totalFrames: number
  mediaStartTime: number
  goals: AnnotationSegment[]
  actions: AnnotationSegment[]
  invalidRanges: InvalidRange[]
  usedAnnotationConfigCodes: string[]
  comments: AnnotationComment[]
  nextGoalSequence: number
  nextActionSequenceByGoal: Record<string, number>
  nextInvalidSequence: number
}

export interface AnnotationWorkspace extends VideoCopySource {
  annotationGuideline?: AnnotationGuideline | null
  productId?: string
  productName?: string
  stage?: VideoStage
  completionNode?: TaskNode
  invalidatedAt?: string | null
  invalidatedNode?: TaskNode
  workType?: VideoWorkType
  scene1?: VideoScene
  scene2?: VideoScene
  supplier?: VideoSupplier
  currentAssigneeId?: string
  videoId: string
  videoCode: string
  dataId: string
  dataName: string
  projectId: string
  projectName: string
  node: TaskNode
  readonly: boolean
  videoUrl: string
  frameRate: number
  durationSeconds: number
  mediaStartTime: number
  currentRevision: number
  labels: LabelItem[]
  labelLibraryBound: boolean
  operationLibraryId: string
  operationLibraryName: string
  result: AnnotationResult
}

export type AnnotationDataStatus = 'pending' | 'processing' | 'completed' | 'voided' | 'exception'

export interface AnnotationDataItem {
  id: string
  name: string
  status: AnnotationDataStatus
  statusLabel: string
  node: TaskNode
  workType: VideoWorkType
  totalDuration: number
  selectedDuration: number
  validDuration: number
  invalidDuration: number
  unselectedDuration: number
  goalCount: number | null
  actionCount: number | null
  ownerName: string
  updatedAt: string
}
