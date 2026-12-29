package domain

import (
	"context"
	"time"
)

// TeacherFilter narrows teacher listing/search queries.
type TeacherFilter struct {
	Query      string
	Field      string
	City       string
	Female     *bool
	Status     TeacherStatus
	PublicOnly bool
	// AvailableOnly keeps only teachers currently accepting bookings (available
	// = true). Public search intentionally shows offline teachers too — marked
	// with a blinking red light in the UI — but فراخوان audience must stay
	// online-only, so dispatch sets this flag.
	AvailableOnly bool
	Limit         int
	Offset        int
	// OfficialServiceID keeps only teachers that publish an active service
	// bound to this official catalog entry (topic browsing / فراخوان).
	OfficialServiceID uint
	// PrioritizeAvailable ranks currently-available teachers first in public
	// search results, before the rating/session-count ordering.
	PrioritizeAvailable bool
}

// UserListFilter narrows the admin account listing.
type UserListFilter struct {
	Role   Role
	Query  string
	Active *bool
	Limit  int
	Offset int
}

// UserRepository persists accounts.
type UserRepository interface {
	Create(ctx context.Context, u *User) error
	Update(ctx context.Context, u *User) error
	ByID(ctx context.Context, id uint) (*User, error)
	ByMobile(ctx context.Context, mobile string) (*User, error)
	ByGoogleID(ctx context.Context, googleID string) (*User, error)
	ByEmail(ctx context.Context, email string) (*User, error)
	List(ctx context.Context, f UserListFilter) ([]User, int64, error)
	AddWallet(ctx context.Context, userID uint, delta int64) error
	Count(ctx context.Context, role Role) (int64, error)
	AdminIDs(ctx context.Context) ([]uint, error)
}

// TeacherOnboardingRepository performs profile creation and role promotion in a
// single database transaction.
type TeacherOnboardingRepository interface {
	CreateTeacherProfile(ctx context.Context, userID uint, teacher *Teacher) error
}

// TeacherRepository persists teacher profiles and their sub-resources.
type TeacherRepository interface {
	Create(ctx context.Context, t *Teacher) error
	Update(ctx context.Context, t *Teacher) error
	ByID(ctx context.Context, id uint) (*Teacher, error)
	ByUserID(ctx context.Context, userID uint) (*Teacher, error)
	List(ctx context.Context, f TeacherFilter) ([]Teacher, int64, error)
	RecomputeRating(ctx context.Context, teacherID uint) error
	Count(ctx context.Context, status TeacherStatus) (int64, error)

	AddService(ctx context.Context, s *Service) error
	UpdateService(ctx context.Context, s *Service) error
	DeleteService(ctx context.Context, teacherID, serviceID uint) error
	ServiceByID(ctx context.Context, id uint) (*Service, error)

	OfficialServices(ctx context.Context) ([]OfficialService, error)
	OfficialServiceByID(ctx context.Context, id uint) (*OfficialService, error)
	OfficialServiceByTitle(ctx context.Context, title string) (*OfficialService, error)
	// FreePublicServices lists active zero-price services of public,
	// approved, verified, available teachers for the «خدمات رایگان» board.
	FreePublicServices(ctx context.Context, limit int) ([]FreeServiceCard, error)

	SetWorkTimes(ctx context.Context, teacherID uint, wt []WorkTime) error
	WorkTimes(ctx context.Context, teacherID uint) ([]WorkTime, error)
	AddWorkTime(ctx context.Context, wt *WorkTime) error
	UpdateWorkTime(ctx context.Context, wt *WorkTime) error
	DeleteWorkTime(ctx context.Context, teacherID, workTimeID uint) error

	ListPendingServices(ctx context.Context) ([]Service, error)
}

// DispatchRepository persists call-out (فراخوان) calls and teacher offers.
type DispatchRepository interface {
	CreateCall(ctx context.Context, call *DispatchCall) error
	CallByID(ctx context.Context, id uint) (*DispatchCall, error)
	CurrentCallForLearner(ctx context.Context, learnerID uint) (*DispatchCall, error)
	SearchingCallForLearner(ctx context.Context, learnerID uint) (*DispatchCall, error)
	UpdateCall(ctx context.Context, call *DispatchCall) error
	ExpireStaleCalls(ctx context.Context, now time.Time) (int64, error)
	// ClaimCallForMatch atomically flips a searching call to matched —
	// the UPDATE only lands when the row is still searching and unexpired.
	// It is the double-book guard of ChooseOffer: under concurrent chooses
	// exactly one caller gets true, everyone else gets a clean conflict.
	ClaimCallForMatch(ctx context.Context, callID uint) (bool, error)

	CountOffers(ctx context.Context, callID uint) (int64, error)
	CreateOffer(ctx context.Context, offer *DispatchOffer) error
	OfferByID(ctx context.Context, id uint) (*DispatchOffer, error)
	OfferForCall(ctx context.Context, callID, teacherID uint) (*DispatchOffer, error)
	UpdateOffer(ctx context.Context, offer *DispatchOffer) error
	OffersOfCall(ctx context.Context, callID uint) ([]DispatchOffer, error)
	MyOfferOfCall(ctx context.Context, callID, teacherID uint) (*DispatchOffer, error)
	WaitingOffersOfTeacher(ctx context.Context, teacherID uint) ([]DispatchOffer, error)
	IgnoreCall(ctx context.Context, callID, teacherID uint) error

	OpenCallsMatchingTeacher(ctx context.Context, teacherID uint, limit int) ([]DispatchCall, error)
}

// SessionRepository persists bookings/sessions.
type SessionRepository interface {
	Create(ctx context.Context, s *Session) error
	Update(ctx context.Context, s *Session) error
	ByID(ctx context.Context, id uint) (*Session, error)
	// ByIdempotencyKey returns the booking created for this idempotency key,
	// or ErrNotFound when the learner has not booked with it yet.
	ByIdempotencyKey(ctx context.Context, learnerID uint, key string) (*Session, error)
	ForLearner(ctx context.Context, learnerID uint, when string) ([]Session, error)
	ForTeacher(ctx context.Context, teacherID uint, statuses []SessionStatus) ([]Session, error)
	List(ctx context.Context, status SessionStatus, limit, offset int) ([]Session, int64, error)
	Count(ctx context.Context, status SessionStatus) (int64, error)
	// Unseen-session tracking: sessions with NULL teacher_seen_at.
	MarkSessionsSeen(ctx context.Context, ids []uint) error
	MarkAllTeacherSessionsSeen(ctx context.Context, teacherID uint) (int64, error)
	StaleInstantPendings(ctx context.Context, now time.Time) ([]Session, error)
	CountTeacherUnseen(ctx context.Context, teacherID uint) (int64, error)
	// Persisted per-session coordination chat.
	SessionMessages(ctx context.Context, sessionID uint, limit int) ([]SessionMessage, error)
	CreateSessionMessage(ctx context.Context, m *SessionMessage) error

	// ── آمار یادگیری و پروفایل عمومی استاد ──
	// DoneStats شمار و مجموع دقیقه‌های جلسات انجام‌شدهٔ یک قرآن‌آموز را
	// می‌دهد (بند ۴ — گزارش یادگیری).
	DoneStats(ctx context.Context, learnerID uint) (done int64, totalMinutes int64, err error)
	// CompletionStats پایهٔ محاسبهٔ نرخ تکمیل جلسات استاد است (بند ۵):
	// شمار جلسات انجام‌شده و کل جلسات چرخهٔ فعال (pending/confirmed/done).
	CompletionStats(ctx context.Context, teacherID uint) (done int64, considered int64, err error)
	// UpcomingBetween sessions in [from, to) used by the bot reminder sweep.
	UpcomingBetween(ctx context.Context, from, to time.Time) ([]Session, error)
}

// LearningRepository داده‌های بند ۴ را نگه می‌دارد: بانک سؤال تعیین‌سطح که
// با seed پر می‌شود و نیازی به ذخیره‌سازی از سمت اپ ندارد، کارنامهٔ
// آزمون‌ها و پروفایل یادگیری کاربر.
type LearningRepository interface {
	ActiveQuestions(ctx context.Context) ([]PlacementQuestion, error)
	CreateAttempt(ctx context.Context, a *PlacementAttempt) error
	LatestAttempt(ctx context.Context, userID uint) (*PlacementAttempt, error)
	AttemptsHistory(ctx context.Context, userID uint, limit int) ([]PlacementAttempt, error)
	ProfileByUser(ctx context.Context, userID uint) (*LearnerLearningProfile, error)
	SaveProfile(ctx context.Context, p *LearnerLearningProfile) error
}

// ReviewRepository persists ratings.
type ReviewRepository interface {
	Create(ctx context.Context, r *Review) error
	ForTeacher(ctx context.Context, teacherID uint) ([]Review, error)
	ForLearner(ctx context.Context, learnerID uint, limit int) ([]Review, error)
	Stats(ctx context.Context, teacherID uint) (avg float64, count int, err error)
	// FactorAverages returns the public multi-factor averages (بند ۶) for a
	// teacher: quality, punctuality and interaction. Zero (unrated) factor
	// rows are excluded via NULLIF so legacy reviews never skew the profile.
	FactorAverages(ctx context.Context, teacherID uint) (quality, punctuality, interaction float64, count int64, err error)
	ListAll(ctx context.Context, limit, offset int) ([]Review, int64, error)
	ByID(ctx context.Context, id uint) (*Review, error)
}

// ReviewTransactionRepository atomically creates a review, marks its session
// rated, refreshes the teacher aggregate, and removes reviews with full
// aggregate repair.
type ReviewTransactionRepository interface {
	RateCompletedSession(ctx context.Context, learnerID uint, review *Review) error
	DeleteReview(ctx context.Context, reviewID uint) error
}

// WalletSums aggregates a user's signed ledger by type for the admin user
// detail view. Values are raw sums of the amount column per transaction kind.
type WalletSums struct {
	Charge     int64 `json:"charge"`
	Session    int64 `json:"session"`
	Earning    int64 `json:"earning"`
	Withdrawal int64 `json:"withdrawal"`
	Commission int64 `json:"commission"`
	Adjust     int64 `json:"adjust"`
}

// WalletRepository persists transactions and withdrawals.
type WalletRepository interface {
	AddTx(ctx context.Context, t *Transaction) error
	Transactions(ctx context.Context, userID uint, limit, offset int) ([]Transaction, error)
	SumsForUser(ctx context.Context, userID uint) (WalletSums, error)
	// SumsForUserSince is SumsForUser restricted to transactions created at or
	// after `since` (بند ۷ — گزارش تسویه استاد برای ماه جاری).
	SumsForUserSince(ctx context.Context, userID uint, since time.Time) (WalletSums, error)
	CreateWithdrawal(ctx context.Context, w *Withdrawal) error
	UpdateWithdrawal(ctx context.Context, w *Withdrawal) error
	WithdrawalByID(ctx context.Context, id uint) (*Withdrawal, error)
	Withdrawals(ctx context.Context, status WithdrawalStatus, limit, offset int) ([]Withdrawal, int64, error)
	WithdrawalsForUser(ctx context.Context, userID uint) ([]Withdrawal, error)
	SumByType(ctx context.Context, t TxType) (int64, error)
}

// OTPRepository persists one-time code digests.
type OTPRepository interface {
	Create(ctx context.Context, c *OTPCode) error
	Latest(ctx context.Context, mobile string) (*OTPCode, error)
	Consume(ctx context.Context, id uint) error
}

// NotificationRepository persists in-app notifications.
type NotificationRepository interface {
	Create(ctx context.Context, n *Notification) error
	ForUser(ctx context.Context, userID uint, limit int) ([]Notification, error)
	MarkRead(ctx context.Context, userID, id uint) error
}

// SupportMessageRepository persists public contact requests.
type SupportMessageRepository interface {
	Create(ctx context.Context, message *SupportMessage) error
	List(ctx context.Context, status SupportMessageStatus, limit, offset int) ([]SupportMessage, int64, error)
	Resolve(ctx context.Context, id uint) error
}

// StaffTicketFilter narrows the staff-side ticket listing.
type StaffTicketFilter struct {
	Status     TicketStatus
	AssignedTo uint // 0 = everyone; >0 = only tickets assigned to that staff id
	Limit      int
	Offset     int
}

// SupportChatRepository persists live support conversations (tickets + chat
// messages) for both the app side and the admin-panel support inbox.
type SupportChatRepository interface {
	CreateTicket(ctx context.Context, ticket *SupportTicket) error
	GetTicket(ctx context.Context, id uint) (*SupportTicket, error)
	UpdateTicket(ctx context.Context, ticket *SupportTicket) error
	ListTicketsForUser(ctx context.Context, userID uint, limit, offset int) ([]SupportTicket, int64, error)
	ListTicketsForStaff(ctx context.Context, filter StaffTicketFilter) ([]SupportTicket, int64, error)
	AppendMessage(ctx context.Context, message *SupportChatMessage) error
	ListMessages(ctx context.Context, ticketID uint, afterID uint, limit int) ([]SupportChatMessage, error)
	LastMessage(ctx context.Context, ticketID uint) (*SupportChatMessage, error)
	ResetUserUnread(ctx context.Context, ticketID uint) error
	ResetStaffUnread(ctx context.Context, ticketID uint) error
	UserUnreadTotal(ctx context.Context, userID uint) (int64, error)
	StaffUnreadTotal(ctx context.Context) (int64, error)
	CountByStatus(ctx context.Context, status TicketStatus) (int64, error)
	SupportAgents(ctx context.Context) ([]User, error)
	SetSupportAgent(ctx context.Context, userID uint, enabled bool) error
	FindUserByMobile(ctx context.Context, mobile string) (*User, error)
	FindUserByID(ctx context.Context, userID uint) (*User, error)
}

// AdminAuditRepository persists privileged action logs.
type AdminAuditRepository interface {
	Create(ctx context.Context, entry *AdminAuditLog) error
	List(ctx context.Context, limit, offset int) ([]AdminAuditLog, int64, error)
}

// SettingRepository persists platform configuration key/value pairs.
type SettingRepository interface {
	All(ctx context.Context) (map[string]string, error)
	SetMany(ctx context.Context, values map[string]string) error
}

// PostFilter narrows blog article listing queries.
type PostFilter struct {
	Query    string
	Category string
	Status   PostStatus
	Public   bool
	Limit    int
	Offset   int
}

// PostRepository persists blog articles.
type PostRepository interface {
	Create(ctx context.Context, p *Post) error
	Update(ctx context.Context, p *Post) error
	Delete(ctx context.Context, id uint) error
	ByID(ctx context.Context, id uint) (*Post, error)
	BySlug(ctx context.Context, slug string) (*Post, error)
	SlugTaken(ctx context.Context, slug string, excludeID uint) (bool, error)
	List(ctx context.Context, f PostFilter) ([]Post, int64, error)
	IncrementViews(ctx context.Context, id uint) error
	Stats(ctx context.Context) (total, published, drafts int64, views int64, err error)
	Categories(ctx context.Context) ([]string, error)
}

// PaymentOrderFilter narrows admin-facing gateway order queries.
type PaymentOrderFilter struct {
	UserID uint
	Status PaymentStatus
	Limit  int
	Offset int
}

// PaymentOrderStore persists gateway payment orders (wallet top-ups and
// future product purchases). Settlement money-moves live in FinancialRepository
// so balance, ledger and lifecycle updates stay atomic.
type PaymentOrderStore interface {
	Create(ctx context.Context, o *PaymentOrder) error
	ByResNum(ctx context.Context, resNum string) (*PaymentOrder, error)
	ByID(ctx context.Context, id uint) (*PaymentOrder, error)
	// ByIdempotencyKey returns the order created for this idempotency key,
	// or ErrNotFound when the user has not created one yet.
	ByIdempotencyKey(ctx context.Context, userID uint, key string) (*PaymentOrder, error)
	// BindBankToken stores the freshly minted gateway token on the pending
	// order BEFORE the token is exposed to the purchaser (Monafaseh
	// semantics — the callback must echo this exact token).
	BindBankToken(ctx context.Context, id uint, token string) error
	// BindReceipt atomically claims the bank receipt for this order.
	// Returns ErrConflict when the receipt cannot be claimed; the caller may
	// re-read the order to distinguish idempotent replays.
	BindReceipt(ctx context.Context, id uint, refNum string) error
	RecentForUser(ctx context.Context, userID uint, limit int) ([]PaymentOrder, error)
	List(ctx context.Context, f PaymentOrderFilter) ([]PaymentOrder, int64, error)
}

// ResourceRepository کتابخانهٔ منابع آموزشی (بند ۹) را می‌خواند؛ فهرست
// عمومی است و پیاده‌سازی فقط منابع منتشرشده را برمی‌گرداند.
type ResourceRepository interface {
	List(ctx context.Context, f ResourceFilter) ([]Resource, error)
}
