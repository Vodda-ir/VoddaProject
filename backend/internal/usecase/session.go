package usecase

import (
	"context"
	"strings"
	"time"

	"vodda/backend/internal/config"
	"vodda/backend/internal/domain"
)

// AwaitingPaymentWindow bounds how long a gateway reservation holds its slot
// before the lazy sweep cancels it and frees the time again.
const AwaitingPaymentWindow = 45 * time.Minute

// BookingGateway is the subset of the payment usecase the booking flow needs.
type BookingGateway interface {
	CreateBookingPayment(ctx context.Context, user *domain.User, session *domain.Session, returnPath string) (*TopupResult, error)
}

// BookResult carries the created session plus, for online payments, the Sep
// token the client posts to OnlinePG (Monafaseh create semantics — the token
// never travels in a URL).
type BookResult struct {
	Session       *domain.Session `json:"session"`
	Token         string          `json:"token,omitempty"`
	ResNum        string          `json:"res_num,omitempty"`
	PaidViaWallet bool            `json:"paid_via_wallet"`
}

// SessionUsecase orchestrates bookings, the session lifecycle, and the
// associated wallet movements (escrow on booking, payout on completion).
type SessionUsecase struct {
	sessions  domain.SessionRepository
	teachers  domain.TeacherRepository
	users     domain.UserRepository
	wallet    domain.WalletRepository
	financial domain.FinancialRepository
	notif     domain.NotificationRepository
	payments  BookingGateway
	bot       BotCardNotifier
	cfg       *config.Config
}

// NewSessionUsecase builds a SessionUsecase. The optional FinancialRepository
// preserves compatibility with existing tests while production injects an atomic
// transaction boundary.
func NewSessionUsecase(s domain.SessionRepository, t domain.TeacherRepository, u domain.UserRepository, w domain.WalletRepository, n domain.NotificationRepository, cfg *config.Config, financial ...domain.FinancialRepository) *SessionUsecase {
	var f domain.FinancialRepository
	if len(financial) > 0 {
		f = financial[0]
	}
	return &SessionUsecase{sessions: s, teachers: t, users: u, wallet: w, financial: f, notif: n, cfg: cfg}
}

// WithBookingGateway attaches the online-payment usecase used by the
// "gateway" booking method. Passing nil keeps wallet-only bookings.
func (uc *SessionUsecase) WithBookingGateway(payments BookingGateway) *SessionUsecase {
	uc.payments = payments
	return uc
}

// WithBot wires the messenger-bot card hook (best-effort fanout).
func (uc *SessionUsecase) WithBot(bot BotCardNotifier) *SessionUsecase {
	uc.bot = bot
	return uc
}

// BookInput is the learner's booking request.
type BookInput struct {
	TeacherID     uint
	ServiceID     uint
	ScheduledAt   time.Time
	Note          string
	PaymentMethod string // "wallet" (default) | "gateway"
	// ReturnPath is the client-chosen callback landing path. Only
	// validated "/app..." paths are stored on the payment order; empty
	// keeps the legacy panel landing.
	ReturnPath string
	// SkipWorkTimeCheck bypasses the teacher's weekly work-time template.
	// The dispatch (فراخوان) confirm path uses it: the teacher already opted
	// in by accepting the call, so the learner's chosen hour stands even if
	// it falls outside the weekly template. Overlap checks still apply.
	SkipWorkTimeCheck bool
	// Instant marks a جلسهٔ فوری — an immediate booking created minutes
	// before start. Requires the teacher's instant switch to be on and
	// ignores the weekly template.
	Instant bool
	// ViaDispatch marks the booking as born from a فراخوان confirm — used
	// by the settlement path to auto-confirm instant dispatch sessions.
	ViaDispatch bool
	// In-person bookings (جلسات حضوری) declare where the meeting happens:
	// "teacher" (at the teacher's registered address) or "learner" with the
	// learner-provided address in InPersonAddress. Ignored for online modes.
	InPersonPlace   string
	InPersonAddress string
}

// Book creates a booking: the wallet method charges the learner's wallet up
// front; the gateway method reserves the slot and hands the learner to the
// Saman Sep payment page, activating the session after settlement.
func (uc *SessionUsecase) Book(ctx context.Context, learnerID uint, in BookInput) (*BookResult, error) {
	uc.cancelExpiredAwaiting(ctx)
	uc.expireStaleInstantPending(ctx)

	gatewayPayment := in.PaymentMethod == "gateway"
	if in.PaymentMethod != "" && in.PaymentMethod != "wallet" && in.PaymentMethod != "gateway" {
		return nil, domain.ErrValidation
	}
	if gatewayPayment && uc.payments == nil {
		return nil, domain.ErrForbidden
	}

	teacher, err := uc.teachers.ByID(ctx, in.TeacherID)
	if err != nil {
		return nil, err
	}
	if teacher.Status != domain.TeacherApproved || !teacher.Verified {
		return nil, domain.ErrTeacherNotReady
	}
	if !teacher.Available {
		return nil, domain.ErrTeacherOffline
	}
	if in.Instant && !teacher.InstantEnabled {
		return nil, domain.ErrInstantUnavailable
	}
	if teacher.UserID == learnerID {
		return nil, domain.ErrSelfBooking
	}

	svc, err := uc.teachers.ServiceByID(ctx, in.ServiceID)
	if err != nil || svc.TeacherID != teacher.ID || !svc.Active || svc.Price < 0 || svc.Duration <= 0 || svc.Duration > 240 {
		return nil, domain.ErrValidation
	}
	if len(in.Note) > 500 {
		return nil, domain.ErrValidation
	}
	if svc.Price == 0 && !teacher.FreeEnabled {
		return nil, domain.ErrFreeUnavailable
	}

	// جلسات حضوری — قواعد مخصوص حضور: رزرو فوری معنا ندارد (استاد باید خود را
	// به محل برساند) و محل برگزاری باید صریح انتخاب شده باشد.
	inPerson := svc.Mode == domain.ModeInPerson
	if inPerson {
		if in.Instant {
			return nil, domain.ErrValidation
		}
		place := strings.TrimSpace(in.InPersonPlace)
		if place != "teacher" && place != "learner" {
			return nil, domain.ErrValidation
		}
		if place == "teacher" && strings.TrimSpace(teacher.InPersonAddress) == "" {
			return nil, domain.ErrValidation
		}
		if place == "learner" {
			addr := strings.TrimSpace(in.InPersonAddress)
			if len([]rune(addr)) < 5 || len([]rune(addr)) > 255 {
				return nil, domain.ErrValidation
			}
		}
	} else {
		// فیلدهای حضوری برای جلسات آنلاین بی‌معنا هستند — نادیده گرفته می‌شوند.
		in.InPersonPlace, in.InPersonAddress = "", ""
	}

	now := time.Now()
	if in.Instant {
		// جلسهٔ فوری — رزرو همین لحظه: پنجرهٔ آغاز کوتاه و بدون قالب هفتگی.
		if in.ScheduledAt.Before(now.Add(-time.Minute)) || in.ScheduledAt.After(now.Add(15*time.Minute)) {
			return nil, domain.ErrValidation
		}
	} else if in.ScheduledAt.Before(now.Add(5*time.Minute)) || in.ScheduledAt.After(now.AddDate(0, 6, 0)) {
		return nil, domain.ErrValidation
	}
	if !in.SkipWorkTimeCheck && !in.Instant {
		if err := uc.ensureWithinWorkTime(ctx, teacher.ID, in.ScheduledAt, svc.Duration); err != nil {
			return nil, err
		}
	}
	if err := uc.ensureNoOverlap(ctx, learnerID, teacher.ID, in.ScheduledAt, svc.Duration); err != nil {
		return nil, err
	}

	learner, err := uc.users.ByID(ctx, learnerID)
	if err != nil {
		return nil, err
	}
	if !learner.Active {
		return nil, domain.ErrForbidden
	}
	if !gatewayPayment && learner.Wallet < svc.Price {
		return nil, domain.ErrInsufficient
	}

	// Title/body of the teacher notification — the mobile client rings the
	// summon chime for these titles (see CallAlertBar matching).
	notifyTitle := "درخواست جلسه جدید: " + svc.Title
	notifyBody := "یک قرآن‌آموز برای «" + svc.Title + "» درخواست جلسه ثبت کرد؛ از بخش درخواست‌ها تأیید یا رد کنید."
	if inPerson {
		notifyTitle = "درخواست جلسهٔ حضوری جدید: " + svc.Title
		notifyBody = "یک قرآن‌آموز جلسهٔ حضوری «" + svc.Title + "» رزرو کرد؛ از بخش درخواست‌های جلسه تأیید یا رد کنید."
	} else if in.Instant {
		notifyTitle = "جلسهٔ فوری جدید: " + svc.Title
		notifyBody = "یک قرآن‌آموز همین حالا درخواست جلسهٔ فوری ثبت کرد؛ سریع تأیید کنید تا کلاس آغاز شود."
	} else if svc.Price == 0 {
		notifyTitle = "درخواست جلسهٔ رایگان: " + svc.Title
		notifyBody = "یک قرآن‌آموز جلسهٔ رایگان شما را رزرو کرد؛ از بخش درخواست‌های جلسه تأیید کنید."
	}

	s := &domain.Session{
		LearnerID:   learnerID,
		TeacherID:   teacher.ID,
		ServiceID:   svc.ID,
		Title:       svc.Title,
		ScheduledAt: in.ScheduledAt.UTC(),
		Duration:    svc.Duration,
		Price:       svc.Price,
		Status:      domain.SessionPending,
		Note:        in.Note,
		Instant:     in.Instant,
		ViaDispatch: in.ViaDispatch,
		Mode:        svc.Mode,
	}
	// snapshot محل برگزاری حضوری — نشانی استاد یا نشانی واردهٔ قرآن‌آموز
	if inPerson {
		s.InPersonPlace = strings.TrimSpace(in.InPersonPlace)
		if s.InPersonPlace == "teacher" {
			s.InPersonAddress = strings.TrimSpace(teacher.InPersonAddress)
		} else {
			s.InPersonAddress = strings.TrimSpace(in.InPersonAddress)
		}
	}

	if gatewayPayment {
		if uc.financial != nil {
			if err := uc.financial.CreateAwaitingSession(ctx, s); err != nil {
				return nil, err
			}
		} else {
			s.Status = domain.SessionAwaitingPayment
			if err := uc.sessions.Create(ctx, s); err != nil {
				return nil, err
			}
		}
		payment, err := uc.payments.CreateBookingPayment(ctx, learner, s, in.ReturnPath)
		if err != nil {
			// Free the reserved slot so the learner can retry cleanly.
			uc.cancelAwaitingSession(ctx, s.ID, "شروع پرداخت ناموفق بود")
			return nil, err
		}
		return &BookResult{Session: s, Token: payment.Token, ResNum: payment.ResNum, PaidViaWallet: false}, nil
	}

	// خدمات رایگان — جلسهٔ صفر تومانی: بدون کسر کیف پول، بدون درگاه؛
	// درخواست مستقیم به صف تأیید استاد می‌رود.
	if svc.Price == 0 {
		if uc.financial != nil {
			if err := uc.financial.CreateFreeSession(ctx, s); err != nil {
				return nil, err
			}
		} else {
			if err := uc.sessions.Create(ctx, s); err != nil {
				return nil, err
			}
		}
		uc.notify(ctx, teacher.UserID, notifyTitle, notifyBody)
		uc.notifyAdminsBooking(ctx, in.Instant, svc.Title, svc.Price)
		return &BookResult{Session: s, PaidViaWallet: false}, nil
	}

	if uc.financial != nil {
		if err := uc.financial.CreateFundedSession(ctx, s); err != nil {
			return nil, err
		}
	} else {
		// Compatibility fallback for isolated tests; production always injects the
		// atomic financial repository.
		if err := uc.sessions.Create(ctx, s); err != nil {
			return nil, err
		}
		if err := uc.users.AddWallet(ctx, learnerID, -svc.Price); err != nil {
			uc.cancelUnfundedSession(ctx, s)
			return nil, err
		}
		if err := uc.wallet.AddTx(ctx, &domain.Transaction{
			UserID: learnerID, Type: domain.TxSession,
			Title: "رزرو جلسه: " + svc.Title, Amount: -svc.Price, RefID: s.ID,
		}); err != nil {
			_ = uc.users.AddWallet(ctx, learnerID, svc.Price)
			uc.cancelUnfundedSession(ctx, s)
			return nil, err
		}
	}

	uc.notify(ctx, teacher.UserID, notifyTitle, notifyBody)
	uc.notifyAdminsBooking(ctx, in.Instant, svc.Title, svc.Price)
	return &BookResult{Session: s, PaidViaWallet: true}, nil
}
