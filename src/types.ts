export type ReviewStatus = 'Submitted' | 'Under Review' | 'Accepted';

export interface StoredSubmission {
  trackingId: string;
  authorName: string;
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
}

export interface StoredDelegate {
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
  registeredAt: string;
  utrVerified?: boolean;
  utrVerifiedAt?: string;
  emailVerified?: boolean;
  emailVerifiedAt?: string;
  checkedInDay1?: boolean;
  checkedInDay2?: boolean;
  checkedInAt?: string;
}

export interface AdminUser {
  email: string;
  role: string;
}

export interface AuditLogEntry {
  id: string;
  timestamp: string;
  actor: string;
  action: string;
  targetId: string;
  detail: string;
}
