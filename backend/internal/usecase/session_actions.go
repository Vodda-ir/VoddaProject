package usecase

import (
	"context"
	"fmt"
	"time"
	"vodda/backend/internal/domain"
)

// SessionStatusOf reports a session's lifecycle state (pending, confirmed,
// awaiting_payment, canceled, …). The dispatch learner view uses it to tell a
// genuinely reserved session from an abandoned gateway window.
func (uc *SessionUsecase) SessionStatusOf(ctx context.Context, sessionID uint) (string, error) {
	s, err := uc.sessions.ByID(ctx, sessionID)
	if err != nil {
		return "", err
	}
	return string(s.Status), nil
}

// ConfirmInstantDispatch auto-confirms an instant session created through the
// فراخوان: the teacher already committed by submitting the offer, so the class
// is ready the same moment the learner confirms — no second accept needed.
// Silently skips anything that does not match (wrong teacher, not instant,
// not pending — e.g. awaiting gateway payment) so callers can stay optimistic.
func (uc *SessionUsecase) ConfirmInstantDispatch(ctx context.Context, sessionID, teacherID uint) error {
	s, err := uc.sessions.ByID(ctx, sessionID)
	if err != nil {
		return err
	}
	if s.TeacherID != teacherID || !s.Instant || !s.ViaDispatch || s.Status != domain.SessionPending {
		return nil
	}
	s.Status = domain.SessionConfirmed
	if err := uc.sessions.Update(ctx, s); err != nil {
		return err
	}
	uc.notify(ctx, s.LearnerID, "جلسهٔ فوری آماده است",
		"استاد فراخوان شما را پذیرفت و جلسه قطعی شد؛ همین حالا می‌توانید وارد کلاس تصویری شوید.")
	if s.Teacher != nil {
		uc.notify(ctx, s.Teacher.UserID, "جلسهٔ فوری قطعی شد",
			"کاربر پیشنهاد شما را انتخاب کرد و جلسه فوری قطعی شد؛ همین حالا وارد کلاس شوید.")
	}
	return nil
}

// Accept confirms a pending session (teacher action).
func (uc *SessionUsecase) Accept(ctx context.Context, userID, sessionID uint) (*domain.Session, error) {
	s, _, err := uc.ownTeacherSession(ctx, userID, sessionID)
	if err != nil {
		return nil, err
	}
	if s.Status != domain.SessionPending {
		return nil, domain.ErrConflict
	}
	// جلسهٔ فوری تا پایان بازهٔ خودش قابل تأیید است (استاد ممکن است با
	// کمی تأخیر ببیند)؛ جلسهٔ معمولی فقط پیش از آغاز رسمی.
	acceptDeadline := s.ScheduledAt
	if s.Instant {
		acceptDeadline = s.ScheduledAt.Add(time.Duration(s.Duration) * time.Minute)
	}
	if time.Now().After(acceptDeadline) {
		return nil, domain.ErrConflict
	}
	s.Status = domain.SessionConfirmed
	if err := uc.sessions.Update(ctx, s); err != nil {
		return nil, err
	}
	uc.notify(ctx, s.LearnerID, "جلسه تأیید شد", "استاد درخواست جلسه‌ی شما را تأیید کرد.")
	return s, nil
}

// Reject declines a pending session and refunds the learner.
func (uc *SessionUsecase) Reject(ctx context.Context, userID, sessionID uint, reason string) (*domain.Session, error) {
	s, _, err := uc.ownTeacherSession(ctx, userID, sessionID)
	if err != nil {
		return nil, err
	}
	if s.Status != domain.SessionPending {
		return nil, domain.ErrConflict
	}
	if len(reason) > 255 {
		return nil, domain.ErrValidation
	}

	if uc.financial != nil {
		if err := uc.financial.CancelAndRefundSession(ctx, s, []domain.SessionStatus{domain.SessionPending}, reason); err != nil {
			return nil, err
		}
	} else {
		previousStatus, previousReason := s.Status, s.RejectNote
		s.Status = domain.SessionCanceled
		s.RejectNote = reason
		if err := uc.sessions.Update(ctx, s); err != nil {
			return nil, err
		}
		if err := uc.refund(ctx, s); err != nil {
			s.Status, s.RejectNote = previousStatus, previousReason
			_ = uc.sessions.Update(ctx, s)
			return nil, err
		}
	}
	uc.notify(ctx, s.LearnerID, "جلسه لغو شد",
		"🚫 استاد درخواست جلسهٔ «"+s.Title+"» را رد کرد."+"\n↩️ مبلغ "+fmt.Sprintf("%d", s.Price)+" تومان به‌طور کامل به کیف پول شما بازگشت داده شد."+"\n🧾 ردیف بازگشت وجه در تراکنش‌های کیف پول ثبت شده است.")
	return s, nil
}

// Cancel lets the learner cancel a not-yet-held session and refunds them.
func (uc *SessionUsecase) Cancel(ctx context.Context, learnerID, sessionID uint) (*domain.Session, error) {
	s, err := uc.sessions.ByID(ctx, sessionID)
	if err != nil {
		return nil, err
	}
	if s.LearnerID != learnerID {
		return nil, domain.ErrForbidden
	}
	if s.Status != domain.SessionPending && s.Status != domain.SessionConfirmed {
		return nil, domain.ErrConflict
	}

	if uc.financial != nil {
		if err := uc.financial.CancelAndRefundSession(ctx, s, []domain.SessionStatus{domain.SessionPending, domain.SessionConfirmed}, "لغو توسط قرآن‌آموز"); err != nil {
			return nil, err
		}
	} else {
		previousStatus := s.Status
		s.Status = domain.SessionCanceled
		if err := uc.sessions.Update(ctx, s); err != nil {
			return nil, err
		}
		if err := uc.refund(ctx, s); err != nil {
			s.Status = previousStatus
			_ = uc.sessions.Update(ctx, s)
			return nil, err
		}
	}
	if teacher, err := uc.teachers.ByID(ctx, s.TeacherID); err == nil {
		uc.notify(ctx, teacher.UserID, "جلسه لغو شد", "قرآن‌آموز جلسه را لغو کرد.")
	}
	return s, nil
}

// Complete marks a confirmed session done and settles the teacher's earnings,
// deducting the platform commission.
func (uc *SessionUsecase) Complete(ctx context.Context, userID, sessionID uint) (*domain.Session, error) {
	s, teacher, err := uc.ownTeacherSession(ctx, userID, sessionID)
	if err != nil {
		return nil, err
	}
	if s.Status != domain.SessionConfirmed {
		return nil, domain.ErrConflict
	}
	// پایان جلسه پس از آغاز رسمی مجاز است (جلسه ممکن است زودتر از مدت
	// رزروشده تمام شود)؛ پیش از آغاز رسمی خیر.
	if time.Now().Before(s.ScheduledAt) {
		return nil, domain.ErrConflict
	}

	commission := s.Price * int64(uc.cfg.PlatformCommissionPercent) / 100
	earning := s.Price - commission
	if earning < 0 {
		return nil, domain.ErrInternal
	}

	if uc.financial != nil {
		if err := uc.financial.CompleteAndSettleSession(ctx, s, teacher.UserID, earning, commission); err != nil {
			return nil, err
		}
	} else {
		// Compatibility fallback for isolated tests.
		s.Status = domain.SessionDone
		if err := uc.sessions.Update(ctx, s); err != nil {
			return nil, err
		}
		if err := uc.users.AddWallet(ctx, teacher.UserID, earning); err != nil {
			s.Status = domain.SessionConfirmed
			_ = uc.sessions.Update(ctx, s)
			return nil, err
		}
		if err := uc.wallet.AddTx(ctx, &domain.Transaction{
			UserID: teacher.UserID, Type: domain.TxEarning,
			Title: "درآمد ناخالص جلسه: " + s.Title, Amount: s.Price, RefID: s.ID,
		}); err != nil {
			_ = uc.users.AddWallet(ctx, teacher.UserID, -earning)
			s.Status = domain.SessionConfirmed
			_ = uc.sessions.Update(ctx, s)
			return nil, err
		}
		_ = uc.wallet.AddTx(ctx, &domain.Transaction{
			UserID: teacher.UserID, Type: domain.TxCommission,
			Title: "کارمزد پلتفرم", Amount: -commission, RefID: s.ID,
		})
		teacher.Sessions++
		_ = uc.teachers.Update(ctx, teacher)
	}
	uc.notify(ctx, s.LearnerID, "جلسه برگزار شد", "جلسه‌ی شما به پایان رسید. لطفاً امتیاز دهید.")
	// کارت امتیازدهی در بله (فاز گزارش‌محور)
	if uc.bot != nil {
		uc.bot.NotifyCard(ctx, s.LearnerID, domain.BotKindSessionDone, &domain.BotCardData{
			Title: "جلسه انجام شد",
			Icon:  "rate",
			Rows: [][]string{
				{"📖 جلسه: ", s.Title},
				{"🕐 زمان: ", tehranFullTime(s.ScheduledAt)},
				{"💰 مبلغ: ", fmt.Sprintf("%s تومان", toFaDigits(comma(s.Price)))},
				{"🆔 کد جلسه: ", toFa(int64(s.ID))},
			},
			Footer: "⭐ امتیاز شما در پروفایل استاد ثبت می‌شود و به بهترشدن کیفیت کمک می‌کند.",
			Buttons: []domain.BotButton{
				{Label: "⭐ امتیاز به جلسه", Callback: fmt.Sprintf("fb:%d", s.ID)},
				{Label: "🏠 منوی اصلی", Callback: "menu"},
			},
		})
		uc.bot.NotifyCard(ctx, teacher.UserID, domain.BotKindWallet, &domain.BotCardData{
			Title: "تسویه جلسه",
			Icon:  "wallet",
			Rows: [][]string{
				{"✅ جلسه برگزار شد: ", s.Title},
				{"💰 درآمد خالص: ", fmt.Sprintf("%s تومان", toFaDigits(comma(earning)))},
				{"📊 کارمزد پلتفرم: ", fmt.Sprintf("%s تومان", toFaDigits(comma(commission)))},
			},
			Footer: "مبلغ به کیف پول شما اضافه شد.",
			Buttons: []domain.BotButton{
				{Label: "💳 کیف پول", Section: "wallet"},
				{Label: "🏠 منوی اصلی", Callback: "menu"},
			},
		})
	}
	return s, nil
}

func (uc *SessionUsecase) notify(ctx context.Context, userID uint, title, body string) {
	if userID == 0 {
		return
	}
	_ = uc.notif.Create(ctx, &domain.Notification{UserID: userID, Title: title, Body: body})
}

// notifyAdminsBooking pushes the live booking event to admin accounts.
func (uc *SessionUsecase) notifyAdminsBooking(ctx context.Context, instant bool, serviceTitle string, price int64) {
	title := "مدیریت: رزرو جلسه جدید"
	if instant {
		title = "مدیریت: جلسهٔ فوری رزرو شد"
	}
	NotifyAdmins(ctx, uc.notif, uc.users, title,
		"جلسهٔ «"+serviceTitle+"» رزرو شد؛ مبلغ "+fmt.Sprintf("%d", price)+" تومان.")
}
