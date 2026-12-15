export type ReviewStatus = 'Submitted' | 'Plagiarism Check' | 'Under Review' | 'Accepted';

export interface StoredSubmission {
  trackingId: string;
  authorName: string;
  coAuthors?: string[];
  email: string;
  phone?: string;
  institution?: string;
  trackId?: string;
  trackTitle: string;
  paperTitle: string;
  abstract?: string;
  fileName?: string;
  fileSize?: string;
  hasFile?: boolean;
  submittedAt: string;
  reviewStatus?: ReviewStatus;
  similarityScore?: number;
  plagiarismCheckedAt?: string;
}

export interface StoredDelegate {
  accommodationRequested?: boolean;
  certificate?: {id:string; templateId?:string; issuedAt:string; revokedAt?:string; fullName:string; institution:string};
  delegateId: string;
  fullName: string;
  email: string;
  phone?: string;
  institution: string;
  category: string;
  badge: string;
  feeAmount: string;
  presentationType: string;
  paymentMode: string;
  utrNumber?: string;
  payerName?: string;
  hasPaymentProof?: boolean;
  paymentProofName?: string;
  hasPhoto?: boolean;
  photoDataUrl?: string;
  photoUnsupported?: boolean;
  submittedIp?: string;
  registeredAt: string;
  paymentVersion?: number;
  rejectionReason?: string;
  verifiedAtIso?: string;
  registeredAtIso?: string;
  paymentHistory?: {at:string; by:string; action:string; reason?:string; reference?:string}[];
  utrVerified?: boolean;
  utrVerifiedAt?: string;
  emailVerified?: boolean;
  emailVerifiedAt?: string;
  checkedInDay1?: boolean;
  checkedInDay2?: boolean;
  checkedInAt?: string;
}

export type FacultyPermission =
  | 'overview'
  | 'delegates'
  | 'submissions'
  | 'checkin'
  | 'cms'
  | 'broadcast'
  | 'audit';

export interface BroadcastLogEntry {
  id: string;
  timestamp: string;
  senderEmail: string;
  subject: string;
  targetAudience: string;
  recipientCount: number;
  sentCount: number;
  queuedCount: number;
  status: string;
  htmlContent?: string;
  deliveryResults?: Array<{ email: string; ok: boolean }>;
}

export type EmailTemplateType =
  | 'CERTIFICATE'
  | 'VERIFIED_PASS'
  | 'UTR_REJECTED'
  | 'MANUSCRIPT_STATUS'
  | 'FACULTY_INVITE'
  | 'GENERAL';

export type EmailDeliveryStatus = 'sent' | 'failed' | 'bounced';

export interface EmailDeliveryLogEntry {
  id: string;
  to: string;
  passId?: string;
  template: EmailTemplateType;
  subject: string;
  status: EmailDeliveryStatus;
  providerId?: string;
  error?: string;
  attempts: number;
  timestamp: string;
}

export interface EmailLogCounts {
  total: number;
  sent: number;
  failed: number;
  bounced: number;
}

export interface AdminUser {
  email: string;
  role: string;
  name?: string;
  isSuperAdmin?: boolean;
  permissions?: string[];
}

export interface FacultyAccount {
  id: string;
  name: string;
  email: string;
  designation: string;
  permissions: FacultyPermission[];
  active: boolean;
  createdAt: string;
  createdBy: string;
  lastLoginAt?: string;
  lastLoginIp?: string;
}

export interface AuditLogEntry {
  id: string;
  timestamp: string;
  actor: string;
  ip?: string;
  action: string;
  targetId: string;
  detail: string;
}
