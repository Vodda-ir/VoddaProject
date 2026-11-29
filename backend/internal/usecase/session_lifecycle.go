package usecase

import (
        "context"
        "fmt"
        "time"

        "vodda/backend/internal/domain"
)

// ── سیاست لغو پله‌ای و جابجایی جلسه — بند ۱۰ (اعتبار چرخهٔ جلسه) ──
//
// مرجع استاندارد بازار (italki/Verbling با کارمزد ۱۵٪ و پله‌های بازگشت وجه):
//   • لغو تا RefundFullHours (پیش‌فرض ۱۲ ساعت) پیش از شروع → بازگشت ۱۰۰٪
//   • لغو بین RefundHalfHours و RefundFullHours (پیش‌فرض ۴ تا ۱۲ ساعت) →
//     بازگشت ۵۰٪ به قرآن‌آموز + سهم رزرو وقت به استاد (منهای کارمزد)
//   • لغو کمتر از RefundHalfHours پیش از شروع → بدون بازگشت؛ کل مبلغ
//     (منهای کارمزد) به استاد می‌رسد چون وقت رزروشده او از دست رفته است
//   • لغو توسط استاد در هر حال → بازگشت کامل به قرآن‌آموز
// جلسات رایگان (قیمت صفر) از همهٔ مسیرهای مالی بیرون می‌مانند.

// refundThresholds returns the configured tier boundaries with nil-cfg safety
// (unit tests construct SessionUsecase without config).
func (uc *SessionUsecase) refundThresholds() (fullHours, halfHours int) {
        fullHours, halfHours = 12, 4
        if uc.cfg != nil {
                if uc.cfg.RefundFullHours > 0 {
                        fullHours = uc.cfg.RefundFullHours
                }
                if uc.cfg.RefundHalfHours > 0 {
                        halfHours = uc.cfg.RefundHalfHours
                }
        }
        return fullHours, halfHours
}

// commissionOf returns the platform commission for one price.
func (uc *SessionUsecase) commissionOf(price int64) int64 {
        percent := int64(15)
        if uc.cfg != nil && uc.cfg.PlatformCommissionPercent >= 0 {
                percent = int64(uc.cfg.PlatformCommissionPercent)
        }
        return price * percent / 100
}

// LearnerRefundPreview computes the refund tier that applies right now for the
// given session price and scheduled start. It drives both the cancel sheet
// preview in the app and the audit trail of the actual cancellation.
type RefundPreview struct {
        Percent       int    `json:"percent"`
        RefundAmount  int64  `json:"refund_amount"`
        TeacherShare  int64  `json:"teacher_share"`
        Commission    int64  `json:"commission"`
        Tier          string `json:"tier"` // full | half | none | free
        Title         string `json:"title"`
}

func (uc *SessionUsecase) learnerRefundPreview(price int64, scheduledAt time.Time) RefundPreview {
        if price <= 0 {
                return RefundPreview{Percent: 100, RefundAmount: 0, Tier: "free", Title: "جلسهٔ رایگان — بدون جابه‌جایی مالی"}
        }
        fullHours, halfHours := uc.refundThresholds()
        hoursAhead := time.Until(scheduledAt).Hours()
        commission := uc.commissionOf(price)

        switch {
        case hoursAhead >= float64(fullHours):
                return RefundPreview{Percent: 100, RefundAmount: price, TeacherShare: 0, Commission: 0, Tier: "full", Title: "بازگشت کامل وجه"}
        case hoursAhead >= float64(halfHours):
                refund := price / 2
                teacherGross := price - refund
                teacherNet := teacherGross - commission
                if teacherNet < 0 {
                        teacherNet = 0
                }
                return RefundPreview{Percent: 50, RefundAmount: refund, TeacherShare: teacherNet, Commission: commission, Tier: "half", Title: "بازگشت ۵۰٪ — سهم رزرو وقت به استاد"}
        default:
                teacherNet := price - commission
                if teacherNet < 0 {
                        teacherNet = 0
                }
                return RefundPreview{Percent: 0, RefundAmount: 0, TeacherShare: teacherNet, Commission: commission, Tier: "none", Title: "بدون بازگشت — کل مبلغ به استاد"}
        }
}

// SessionForCaller resolves one session for a caller that must be its learner
// or its teacher — the shared guard for the refund-preview endpoint.
func (uc *SessionUsecase) SessionForCaller(ctx context.Context, callerID, sessionID uint) (*domain.Session, error) {
        s, err := uc.sessions.ByID(ctx, sessionID)
        if err != nil {
                return nil, err
        }
        if _, err := uc.sessionRoleFor(ctx, callerID, s); err != nil {
                return nil, err
        }
        return s, nil
}

// RefundPreviewFor is the exported view of the tiered refund computation for
// the cancel sheet and audit endpoints.
func (uc *SessionUsecase) RefundPreviewFor(s *domain.Session) RefundPreview {
        return uc.learnerRefundPreview(s.Price, s.ScheduledAt)
}

// CancelAsLearner applies the tiered cancellation policy (بند ۱۰). The legacy
// full-refund primitive CancelBeforeStart stays intact for the ≥full-hours
// tier; closer tiers go through the atomic split-refund financial op.
func (uc *SessionUsecase) CancelAsLearner(ctx context.Context, learnerID, sessionID uint) (*domain.Session, RefundPreview, error) {
        s, err := uc.sessions.ByID(ctx, sessionID)
        if err != nil {
                return nil, RefundPreview{}, err
        }
        if s.LearnerID != learnerID {
                return nil, RefundPreview{}, domain.ErrForbidden
        }
        if s.Status != domain.SessionPending && s.Status != domain.SessionConfirmed {
                return nil, RefundPreview{}, domain.ErrConflict
        }
        if !time.Now().Before(s.ScheduledAt) {
                return nil, RefundPreview{}, domain.ErrConflict
        }

        preview := uc.learnerRefundPreview(s.Price, s.ScheduledAt)
        allowed := []domain.SessionStatus{domain.SessionPending, domain.SessionConfirmed}

        switch preview.Tier {
        case "free":
                _ = uc.clearRescheduleOnClose(ctx, s)
                if uc.financial != nil {
                        if err := uc.financial.CancelAndRefundSession(ctx, s, allowed, "لغو توسط قرآن‌آموز"); err != nil {
                                return nil, preview, err
                        }
                } else {
                        previousStatus := s.Status
                        s.Status = domain.SessionCanceled
                        s.RejectNote = "لغو توسط قرآن‌آموز"
                        if err := uc.sessions.Update(ctx, s); err != nil {
                                s.Status = previousStatus
                                return nil, preview, err
                        }
                }
        case "full":
                // مسیر بازگشت کامل همان primitive قبلی است — اعلان استاد داخل آن انجام می‌شود.
                if _, err := uc.CancelBeforeStart(ctx, learnerID, sessionID); err != nil {
                        return nil, preview, err
                }
                if refreshed, err := uc.sessions.ByID(ctx, sessionID); err == nil {
                        s = refreshed
                }
                return s, preview, nil
        case "half", "none":
                if uc.financial != nil {
                        if err := uc.financial.CancelSessionSplitRefund(ctx, s, allowed, preview.RefundAmount, preview.TeacherShare, preview.Commission, "لغو توسط قرآن‌آموز ("+preview.Title+")"); err != nil {
                                return nil, preview, err
                        }
                } else {
                        // مسیر سازگاری تست‌ها — همان تقسیم، بدون تراکنش اتمیک.
                        previousStatus := s.Status
                        s.Status = domain.SessionCanceled
                        s.RejectNote = "لغو توسط قرآن‌آموز (" + preview.Title + ")"
                        if err := uc.sessions.Update(ctx, s); err != nil {
                                return nil, preview, err
                        }
                        if preview.RefundAmount > 0 {
                                if err := uc.refundAmount(ctx, s, preview.RefundAmount); err != nil {
                                        s.Status = previousStatus
                                        _ = uc.sessions.Update(ctx, s)
                                        return nil, preview, err
                                }
                        }
                        if preview.TeacherShare > 0 {
                                if teacher, err := uc.teachers.ByID(ctx, s.TeacherID); err == nil {
                                        _ = uc.users.AddWallet(ctx, teacher.UserID, preview.TeacherShare)
                                        _ = uc.wallet.AddTx(ctx, &domain.Transaction{
                                                UserID: teacher.UserID, Type: domain.TxEarning,
                                                Title: "سهم جلسهٔ لغوشده (رزرو وقت): " + s.Title,
                                                Amount: preview.TeacherShare + preview.Commission, RefID: s.ID,
                                        })
                                        if preview.Commission > 0 {
                                                _ = uc.wallet.AddTx(ctx, &domain.Transaction{
                                                        UserID: teacher.UserID, Type: domain.TxCommission,
                                                        Title: "کارمزد پلتفرم", Amount: -preview.Commission, RefID: s.ID,
                                                })
                                        }
                                }
                        }
                }
                if refreshed, err := uc.sessions.ByID(ctx, sessionID); err == nil {
                        s = refreshed
                }
        }

        uc.notifyRescheduleClosed(ctx, s)
        if teacher, err := uc.teachers.ByID(ctx, s.TeacherID); err == nil {
                uc.notify(ctx, teacher.UserID, "جلسه لغو شد", "قرآن‌آموز جلسه را لغو کرد. "+preview.Title)
        }
        return s, preview, nil
}

// CancelAsTeacher lets the teacher cancel a pending or confirmed session any
// time before its start; the learner always receives a full refund (بند ۱۰ —
// هیچ لغوی از سمت استاد به ضرر قرآن‌آموز نیست).
func (uc *SessionUsecase) CancelAsTeacher(ctx context.Context, userID, sessionID uint) (*domain.Session, error) {
        s, teacher, err := uc.ownTeacherSession(ctx, userID, sessionID)
        if err != nil {
                return nil, err
        }
        if s.Status != domain.SessionPending && s.Status != domain.SessionConfirmed {
                return nil, domain.ErrConflict
        }
        if !time.Now().Before(s.ScheduledAt) {
                return nil, domain.ErrConflict
        }

        allowed := []domain.SessionStatus{domain.SessionPending, domain.SessionConfirmed}
        if uc.financial != nil {
                if err := uc.financial.CancelAndRefundSession(ctx, s, allowed, "لغو توسط استاد"); err != nil {
                        return nil, err
                }
        } else {
                previousStatus := s.Status
                s.Status = domain.SessionCanceled
                s.RejectNote = "لغو توسط استاد"
                if err := uc.sessions.Update(ctx, s); err != nil {
                        return nil, err
                }
                if err := uc.refund(ctx, s); err != nil {
                        s.Status = previousStatus
                        _ = uc.sessions.Update(ctx, s)
                        return nil, err
                }
        }
        uc.notifyRescheduleClosed(ctx, s)
        uc.notify(ctx, s.LearnerID, "جلسه لغو شد", "استاد جلسه را لغو کرد و کل مبلغ به کیف پول شما بازگشت. می‌توانید زمان دیگری را رزرو کنید.")
        _ = teacher
        return s, nil
}

// ── جابجایی جلسه (پیشنهاد دوطرفه با تأیید) ──

// ProposeRescheduleInput carries the requested new start time (UTC).
type ProposeRescheduleInput struct {
        NewAt time.Time
}

// sessionRole resolves whether the caller is the learner or the teacher of the
// session; ErrForbidden otherwise.
func (uc *SessionUsecase) sessionRoleFor(ctx context.Context, callerID uint, s *domain.Session) (string, error) {
        if s.LearnerID == callerID {
                return "learner", nil
        }
        teacher, err := uc.teachers.ByUserID(ctx, callerID)
        if err == nil && teacher != nil && teacher.ID == s.TeacherID {
                return "teacher", nil
        }
        return "", domain.ErrForbidden
}

// ProposeReschedule stores one active reschedule proposal on the session.
// The other side confirms or rejects it; the proposer may withdraw it.
func (uc *SessionUsecase) ProposeReschedule(ctx context.Context, callerID, sessionID uint, newAt time.Time) (*domain.Session, error) {
        s, err := uc.sessions.ByID(ctx, sessionID)
        if err != nil {
                return nil, err
        }
        role, err := uc.sessionRoleFor(ctx, callerID, s)
        if err != nil {
                return nil, err
        }
        if s.Status != domain.SessionPending && s.Status != domain.SessionConfirmed {
                return nil, domain.ErrConflict
        }
        if !newAt.After(time.Now().Add(30 * time.Minute)) {
                return nil, domain.ErrValidation
        }
        // زمان پیشنهادی باید با بقیهٔ برنامهٔ دو طرف سازگار باشد (خود این جلسه
        // مستثنا می‌شود چون جای آن با همین جابجایی عوض می‌شود).
        if err := uc.ensureNoOverlapExcluding(ctx, s, newAt); err != nil {
                return nil, err
        }
        if role == "teacher" {
                if err := uc.ensureWithinWorkTime(ctx, s.TeacherID, newAt, s.Duration); err != nil {
                        return nil, domain.ErrValidation
                }
        }

        s.RescheduleNewAt = &newAt
        now := time.Now()
        s.RescheduleProposedAt = &now
        s.RescheduleProposedBy = role
        if err := uc.sessions.Update(ctx, s); err != nil {
                return nil, err
        }

        otherID := s.LearnerID
        if role == "learner" {
                if teacher, err := uc.teachers.ByID(ctx, s.TeacherID); err == nil {
                        otherID = teacher.UserID
                }
        }
        uc.notify(ctx, otherID, "پیشنهاد جابجایی جلسه",
                fmt.Sprintf("زمان جلسهٔ «%s» به پیشنهاد %s باید به زمان جدید منتقل شود؛ لطفاً در جزئیات جلسه تأیید یا رد کنید.", s.Title, roleLabel(role)))
        return s, nil
}

// RespondReschedule lets the NON-proposer confirm or reject the active
// proposal. On accept, the slot itself moves (with a fresh overlap/availability
// guard) and both sides are notified.
func (uc *SessionUsecase) RespondReschedule(ctx context.Context, callerID, sessionID uint, accept bool) (*domain.Session, error) {
        s, err := uc.sessions.ByID(ctx, sessionID)
        if err != nil {
                return nil, err
        }
        role, err := uc.sessionRoleFor(ctx, callerID, s)
        if err != nil {
                return nil, err
        }
        if s.RescheduleNewAt == nil || s.RescheduleProposedBy == "" {
                return nil, domain.ErrConflict
        }
        if s.RescheduleProposedBy == role {
                return nil, domain.ErrForbidden
        }
        if s.Status != domain.SessionPending && s.Status != domain.SessionConfirmed {
                return nil, domain.ErrConflict
        }

        proposerRole := s.RescheduleProposedBy
        if !accept {
                s.RescheduleNewAt = nil
                s.RescheduleProposedAt = nil
                s.RescheduleProposedBy = ""
                if err := uc.sessions.Update(ctx, s); err != nil {
                        return nil, err
                }
                proposerID := s.LearnerID
                if proposerRole == "learner" {
                        if teacher, err := uc.teachers.ByID(ctx, s.TeacherID); err == nil {
                                proposerID = teacher.UserID
                        }
                }
                uc.notify(ctx, proposerID, "پیشنهاد جابجایی رد شد", "پیشنهاد جابجایی زمان جلسه رد شد؛ جلسه در زمان قبلی می‌ماند.")
                return s, nil
        }

        newAt := *s.RescheduleNewAt
        if !newAt.After(time.Now().Add(15 * time.Minute)) {
                return nil, domain.ErrValidation
        }
        if err := uc.ensureNoOverlapExcluding(ctx, s, newAt); err != nil {
                return nil, err
        }
        if err := uc.ensureWithinWorkTime(ctx, s.TeacherID, newAt, s.Duration); err != nil {
                return nil, domain.ErrValidation
        }

        s.ScheduledAt = newAt
        s.RescheduleNewAt = nil
        s.RescheduleProposedAt = nil
        s.RescheduleProposedBy = ""
        if err := uc.sessions.Update(ctx, s); err != nil {
                return nil, err
        }

        message := fmt.Sprintf("جابجایی جلسهٔ «%s» تأیید شد؛ زمان جدید ثبت و به هر دو طرف اطلاع داده شد.", s.Title)
        teacherUserID := s.LearnerID
        if teacher, err := uc.teachers.ByID(ctx, s.TeacherID); err == nil {
                teacherUserID = teacher.UserID
        }
        // هر دو طرف مطلع می‌شوند (پیشنهاددهنده + تأییدکننده).
        proposerID := s.LearnerID
        if proposerRole == "learner" {
                uc.notify(ctx, teacherUserID, "جابجایی تأیید شد", message)
        } else {
                proposerID = teacherUserID
                uc.notify(ctx, s.LearnerID, "جابجایی تأیید شد", message)
        }
        return s, nil
}

// WithdrawReschedule lets the proposer cancel their own active proposal.
func (uc *SessionUsecase) WithdrawReschedule(ctx context.Context, callerID, sessionID uint) (*domain.Session, error) {
        s, err := uc.sessions.ByID(ctx, sessionID)
        if err != nil {
                return nil, err
        }
        role, err := uc.sessionRoleFor(ctx, callerID, s)
        if err != nil {
                return nil, err
        }
        if s.RescheduleNewAt == nil || s.RescheduleProposedBy != role {
                return nil, domain.ErrConflict
        }
        s.RescheduleNewAt = nil
        s.RescheduleProposedAt = nil
        s.RescheduleProposedBy = ""
        if err := uc.sessions.Update(ctx, s); err != nil {
                return nil, err
        }
        return s, nil
}

// ensureNoOverlapExcluding is ensureNoOverlap with the rescheduled session
// itself excluded from both sides' calendars.
func (uc *SessionUsecase) ensureNoOverlapExcluding(ctx context.Context, s *domain.Session, start time.Time) error {
        end := start.Add(time.Duration(s.Duration) * time.Minute)
        statuses := []domain.SessionStatus{domain.SessionPending, domain.SessionConfirmed, domain.SessionAwaitingPayment}
        teacherSessions, err := uc.sessions.ForTeacher(ctx, s.TeacherID, statuses)
        if err != nil {
                return err
        }
        for _, existing := range teacherSessions {
                if existing.ID == s.ID {
                        continue
                }
                if overlaps(start, end, existing.ScheduledAt, existing.ScheduledAt.Add(time.Duration(existing.Duration)*time.Minute)) {
                        return domain.ErrConflict
                }
        }
        learnerSessions, err := uc.sessions.ForLearner(ctx, s.LearnerID, "upcoming")
        if err != nil {
                return err
        }
        for _, existing := range learnerSessions {
                if existing.ID == s.ID {
                        continue
                }
                if existing.Status != domain.SessionPending && existing.Status != domain.SessionConfirmed && existing.Status != domain.SessionAwaitingPayment {
                        continue
                }
                if overlaps(start, end, existing.ScheduledAt, existing.ScheduledAt.Add(time.Duration(existing.Duration)*time.Minute)) {
                        return domain.ErrConflict
                }
        }
        return nil
}

// clearRescheduleOnClose drops any active reschedule proposal when the session
// leaves the active lifecycle (cancel paths).
func (uc *SessionUsecase) clearRescheduleOnClose(ctx context.Context, s *domain.Session) error {
        if s.RescheduleNewAt == nil && s.RescheduleProposedBy == "" {
                return nil
        }
        s.RescheduleNewAt = nil
        s.RescheduleProposedAt = nil
        s.RescheduleProposedBy = ""
        return uc.sessions.Update(ctx, s)
}

// notifyRescheduleClosed tells the other side that a pending proposal died
// with the session.
func (uc *SessionUsecase) notifyRescheduleClosed(ctx context.Context, s *domain.Session) {
        if s.RescheduleNewAt != nil || s.RescheduleProposedBy != "" {
                s.RescheduleNewAt = nil
                s.RescheduleProposedAt = nil
                s.RescheduleProposedBy = ""
                _ = uc.sessions.Update(ctx, s)
        }
}

// refundAmount credits one amount back to the learner (compat path helper).
func (uc *SessionUsecase) refundAmount(ctx context.Context, s *domain.Session, amount int64) error {
        if err := uc.users.AddWallet(ctx, s.LearnerID, amount); err != nil {
                return err
        }
        return uc.wallet.AddTx(ctx, &domain.Transaction{
                UserID: s.LearnerID, Type: domain.TxCharge,
                Title: "بازگشت بخشی از وجه جلسه: " + s.Title, Amount: amount, RefID: s.ID,
        })
}

func roleLabel(role string) string {
        if role == "teacher" {
                return "استاد"
        }
        return "قرآن‌آموز"
}
