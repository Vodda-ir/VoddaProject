package domain

import (
	"context"
	"time"
)

// DisputeReason enumerates why a party opened a dispute on a session (بند ۱۰ —
// حل اختلاف جلسه). teacher_absent drives the غیبت استاد flow with the
// documented compensation preset; the rest are general objections.
type DisputeReason string

const (
	DisputeTeacherAbsent DisputeReason = "teacher_absent"
	DisputeLearnerAbsent DisputeReason = "learner_absent"
	DisputeQualityIssue  DisputeReason = "quality_issue"
	DisputeRefundRequest DisputeReason = "refund_request"
	DisputeOther         DisputeReason = "other"
)

// DisputeStatus tracks the dispute lifecycle inside the admin queue.
type DisputeStatus string

const (
	DisputeOpen     DisputeStatus = "open"
	DisputeInReview DisputeStatus = "in_review"
	DisputeResolved DisputeStatus = "resolved"
	DisputeRejected DisputeStatus = "rejected"
)

// SessionDispute is a formal objection raised by the learner or the teacher of
// a session. Resolving never moves money implicitly — the admin decides the
// exact refund/compensation amounts and the usecase applies them as audited
// wallet adjustments (FinancialRepository.AdminAdjustWallet).
type SessionDispute struct {
	ID            uint          `gorm:"primaryKey" json:"id"`
	SessionID     uint          `gorm:"index:idx_dispute_session" json:"session_id"`
	OpenedBy      uint          `gorm:"index" json:"opened_by"`
	OpenedByRole  string        `gorm:"size:10" json:"opened_by_role"` // learner | teacher
	Reason        DisputeReason `gorm:"size:20;index" json:"reason"`
	Description   string        `gorm:"size:1000" json:"description"`
	Status        DisputeStatus `gorm:"size:16;default:open;index" json:"status"`
	Resolution    string        `gorm:"size:1000" json:"resolution"`
	RefundAmount  int64         `json:"refund_amount"`
	Compensation  int64         `json:"compensation"`
	TeacherShare  int64         `json:"teacher_share"`
	HandledBy     *uint         `json:"handled_by,omitempty"`
	SessionTitle  string        `gorm:"-" json:"session_title,omitempty"`
	OpenedByName  string        `gorm:"-" json:"opened_by_name,omitempty"`
	CreatedAt     time.Time     `gorm:"index" json:"created_at"`
	UpdatedAt     time.Time     `json:"updated_at"`

	Session *Session `gorm:"foreignKey:SessionID" json:"session,omitempty"`
}

// OpenDisputes lists dispute statuses that still require admin attention.
func OpenDisputes() []DisputeStatus {
	return []DisputeStatus{DisputeOpen, DisputeInReview}
}

// SessionDisputeRepository persists session disputes for both parties and the
// admin resolution queue.
type SessionDisputeRepository interface {
	Create(ctx context.Context, d *SessionDispute) error
	Update(ctx context.Context, d *SessionDispute) error
	ByID(ctx context.Context, id uint) (*SessionDispute, error)
	ForSession(ctx context.Context, sessionID uint) ([]SessionDispute, error)
	ForUser(ctx context.Context, userID uint, limit int) ([]SessionDispute, error)
	List(ctx context.Context, status DisputeStatus, limit, offset int) ([]SessionDispute, int64, error)
	CountOpenByStatus(ctx context.Context) (map[DisputeStatus]int64, error)
}
