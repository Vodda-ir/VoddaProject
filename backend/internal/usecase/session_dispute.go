package usecase

import (
        "context"
        "strings"
        "time"

        "vodda/backend/internal/domain"
)

// ── حل اختلاف جلسه — بند ۱۰ ──
//
// هر طرف جلسه (قرآن‌آموز یا استاد) می‌تواند روی جلسه اختلاف باز کند؛
// گردش کار: open → (ادمین) in_review → resolved | rejected. ادمین مبلغ‌های
// بازگشت/جبران/سهم استاد را صریح تعیین می‌کند و اعمال پول فقط از مسیر
// FinancialRepository.AdminAdjustWallet (با تراکنش اتمیک و ردیف دفتر) انجام
// می‌شود تا هیچ حرکتی از دفتر مالی بیرون نباشد.

// DisputeUsecase orchestrates the session dispute queue.
type DisputeUsecase struct {
        disputes  domain.SessionDisputeRepository
        sessions  domain.SessionRepository
        teachers  domain.TeacherRepository
        users     domain.UserRepository
        financial domain.FinancialRepository
        notif     domain.NotificationRepository
        cfg       *NoShowConfig
}

// NoShowConfig carries the platform-funded compensation percentage used by the
// غیبت استاد preset. Keeping it explicit avoids wiring the whole app config.
type NoShowConfig struct {
        CompensationPercent int
}

// NewDisputeUsecase builds a DisputeUsecase.
func NewDisputeUsecase(
        disputes domain.SessionDisputeRepository,
        sessions domain.SessionRepository,
        teachers domain.TeacherRepository,
        users domain.UserRepository,
        financial domain.FinancialRepository,
        notif domain.NotificationRepository,
        cfg *NoShowConfig,
) *DisputeUsecase {
        return &DisputeUsecase{
                disputes: disputes, sessions: sessions, teachers: teachers,
                users: users, financial: financial, notif: notif, cfg: cfg,
        }
}

// validDisputeReasons gates the open form to the documented set.
func validDisputeReason(r domain.DisputeReason) bool {
        switch r {
        case domain.DisputeTeacherAbsent, domain.DisputeLearnerAbsent,
                domain.DisputeQualityIssue, domain.DisputeRefundRequest, domain.DisputeOther:
                return true
        }
        return false
}

// OpenDispute files a dispute for one session by its learner or teacher.
func (uc *DisputeUsecase) OpenDispute(ctx context.Context, callerID, sessionID uint, reason domain.DisputeReason, description string) (*domain.SessionDispute, error) {
        description = strings.TrimSpace(description)
        if !validDisputeReason(reason) || len(description) < 5 || len([]rune(description)) > 1000 {
                return nil, domain.ErrValidation
        }
        s, err := uc.sessions.ByID(ctx, sessionID)
        if err != nil {
                return nil, err
        }
        role := ""
        if s.LearnerID == callerID {
                role = "learner"
        } else {
                if teacher, err := uc.teachers.ByUserID(ctx, callerID); err == nil && teacher.ID == s.TeacherID {
                        role = "teacher"
                }
        }
        if role == "" {
                return nil, domain.ErrForbidden
        }
        // اختلاف روی جلسهٔ فعال، برگزارشده یا لغوشده معنا دارد؛ رزرو پرداخت‌نشده خیر.
        if s.Status == domain.SessionAwaitingPayment {
                return nil, domain.ErrConflict
        }
        // هر جلسه حداکثر یک اختلاف باز/در بررسی.
        open, err := uc.disputes.ForSession(ctx, sessionID)
        if err != nil {
                return nil, err
        }
        for _, d := range open {
                if d.Status == domain.DisputeOpen || d.Status == domain.DisputeInReview {
                        return nil, domain.ErrConflict
                }
        }

        dispute := &domain.SessionDispute{
                SessionID:    sessionID,
                OpenedBy:     callerID,
                OpenedByRole: role,
                Reason:       reason,
                Description:  description,
                Status:       domain.DisputeOpen,
        }
        if err := uc.disputes.Create(ctx, dispute); err != nil {
                return nil, err
        }
        uc.notifyAdmins(ctx, dispute, s)
        return dispute, nil
}

// ForSession returns the dispute history of one session for its parties.
func (uc *DisputeUsecase) ForSession(ctx context.Context, callerID, sessionID uint) ([]domain.SessionDispute, error) {
        s, err := uc.sessions.ByID(ctx, sessionID)
        if err != nil {
                return nil, err
        }
        if s.LearnerID != callerID {
                teacher, err := uc.teachers.ByUserID(ctx, callerID)
                if err != nil || teacher.ID != s.TeacherID {
                        return nil, domain.ErrForbidden
                }
        }
        return uc.disputes.ForSession(ctx, sessionID)
}

// MyDisputes lists disputes opened by the caller.
func (uc *DisputeUsecase) MyDisputes(ctx context.Context, callerID uint, limit int) ([]domain.SessionDispute, error) {
        return uc.disputes.ForUser(ctx, callerID, limit)
}

// ResolveInput is the admin decision payload. Refund/compensation go to the
// learner, teacherShare to the teacher; zero amounts are skipped.
type ResolveInput struct {
        Resolution   string
        RefundAmount int64
        Compensation int64 // پلتفرم‌محور — پاداش دلجویی غیبت استاد
        TeacherShare int64
        Reject       bool
}

// Resolve applies the admin decision: audit-safe wallet adjustments, dispute
// status update and notifications for both parties.
func (uc *DisputeUsecase) Resolve(ctx context.Context, adminID, disputeID uint, in ResolveInput) (*domain.SessionDispute, error) {
        in.Resolution = strings.TrimSpace(in.Resolution)
        if len([]rune(in.Resolution)) < 3 || len([]rune(in.Resolution)) > 1000 {
                return nil, domain.ErrValidation
        }
        if in.RefundAmount < 0 || in.Compensation < 0 || in.TeacherShare < 0 {
                return nil, domain.ErrValidation
        }

        dispute, err := uc.disputes.ByID(ctx, disputeID)
        if err != nil {
                return nil, err
        }
        if dispute.Status != domain.DisputeOpen && dispute.Status != domain.DisputeInReview {
                return nil, domain.ErrConflict
        }
        s, err := uc.sessions.ByID(ctx, dispute.SessionID)
        if err != nil {
                return nil, err
        }

        if !in.Reject {
                if uc.financial != nil {
                        if in.RefundAmount > 0 {
                                if err := uc.financial.AdminAdjustWallet(ctx, s.LearnerID, in.RefundAmount, "بازپرداخت اختلاف جلسه: "+s.Title); err != nil {
                                        return nil, err
                                }
                        }
                        if in.Compensation > 0 {
                                if err := uc.financial.AdminAdjustWallet(ctx, s.LearnerID, in.Compensation, "پاداش دلجویی اختلاف جلسه: "+s.Title); err != nil {
                                        return nil, err
                                }
                        }
                        if in.TeacherShare > 0 {
                                teacher, err := uc.teachers.ByID(ctx, s.TeacherID)
                                if err != nil {
                                        return nil, err
                                }
                                if err := uc.financial.AdminAdjustWallet(ctx, teacher.UserID, in.TeacherShare, "تسویه اختلاف جلسه: "+s.Title); err != nil {
                                        return nil, err
                                }
                        }
                }
                dispute.Status = domain.DisputeResolved
        } else {
                dispute.Status = domain.DisputeRejected
        }

        dispute.Resolution = in.Resolution
        dispute.RefundAmount = in.RefundAmount
        dispute.Compensation = in.Compensation
        dispute.TeacherShare = in.TeacherShare
        dispute.HandledBy = &adminID
        if err := uc.disputes.Update(ctx, dispute); err != nil {
                return nil, err
        }

        statusLabel := "رسیدگی و تأیید"
        if in.Reject {
                statusLabel = "رد"
        }
        uc.notify(ctx, dispute.OpenedBy, "نتیجهٔ اختلاف جلسه",
                "درخواست رسیدگی به جلسهٔ «"+s.Title+"» با وضعیت «"+statusLabel+"» نهایی شد.")
        otherID := s.LearnerID
        if dispute.OpenedByRole == "learner" {
                if teacher, err := uc.teachers.ByID(ctx, s.TeacherID); err == nil {
                        otherID = teacher.UserID
                }
        } else {
                otherID = s.LearnerID
        }
        uc.notify(ctx, otherID, "به‌روزرسانی اختلاف جلسه",
                "اختلاف ثبت‌شده روی جلسهٔ «"+s.Title+"» نهایی شد؛ جزئیات در جزئیات جلسه در دسترس است.")
        return dispute, nil
}

// AdminList returns the admin dispute queue with an optional status filter.
func (uc *DisputeUsecase) AdminList(ctx context.Context, status domain.DisputeStatus, limit, offset int) ([]domain.SessionDispute, int64, error) {
        return uc.disputes.List(ctx, status, limit, offset)
}

// PresetsFor returns the documented resolution presets the admin panel offers
// for one dispute (money values are pre-computed from the session price).
func (uc *DisputeUsecase) PresetsFor(ctx context.Context, disputeID uint) (map[string]ResolveInput, error) {
        dispute, err := uc.disputes.ByID(ctx, disputeID)
        if err != nil {
                return nil, err
        }
        s, err := uc.sessions.ByID(ctx, dispute.SessionID)
        if err != nil {
                return nil, err
        }
        compensation := int64(0)
        if dispute.Reason == domain.DisputeTeacherAbsent && uc.cfg != nil && uc.cfg.CompensationPercent > 0 {
                compensation = s.Price * int64(uc.cfg.CompensationPercent) / 100
        }
        return map[string]ResolveInput{
                "full_refund": {Resolution: "بازگشت کامل وجه به قرآن‌آموز", RefundAmount: s.Price, Compensation: compensation},
                "reject":      {Resolution: "پس از بررسی، ادعا تأیید نشد", Reject: true},
        }, nil
}

// noShowCompensationPercent exposes the configured percent for admin UI hints.
func (uc *DisputeUsecase) noShowCompensationPercent() int {
        if uc.cfg == nil || uc.cfg.CompensationPercent < 0 {
                return 10
        }
        return uc.cfg.CompensationPercent
}

func (uc *DisputeUsecase) notifyAdmins(ctx context.Context, d *domain.SessionDispute, s *domain.Session) {
        NotifyAdmins(ctx, uc.notif, uc.users, "مدیریت: اختلاف جلسه جدید",
                "اختلافی روی جلسهٔ «"+s.Title+"» ثبت شد؛ دلایل و رسیدگی در پنل مدیریت.")
}

func (uc *DisputeUsecase) notify(ctx context.Context, userID uint, title, body string) {
        if userID == 0 {
                return
        }
        _ = uc.notif.Create(ctx, &domain.Notification{UserID: userID, Title: title, Body: body})
}

// ── گزارش تسویه استاد — بند ۷ ──

// SettlementPeriod is one money slice of the settlement report.
type SettlementPeriod struct {
        Gross      int64 `json:"gross"`      // جمع درآمد ناخالص جلسات (TxEarning)
        Commission int64 `json:"commission"` // جمع کارمزد (منفی)
        Net        int64 `json:"net"`        // درآمد خالص
        Adjust     int64 `json:"adjust"`     // تعدیل‌ها (جبران‌ها و بازپرداخت‌های ادمین)
}

// SettlementReport is the teacher-facing transparency report (گزارش تسویه):
// month-to-date and all-time aggregates plus withdrawal pipeline status.
type SettlementReport struct {
        CommissionPercent int              `json:"commission_percent"`
        ThisMonth         SettlementPeriod `json:"this_month"`
        AllTime           SettlementPeriod `json:"all_time"`
        Withdrawals       struct {
                PendingAmount   int64 `json:"pending_amount"`
                PendingCount    int64 `json:"pending_count"`
                PaidLast30Days  int64 `json:"paid_last_30_days"`
                PaidCount30Days int64 `json:"paid_count_30_days"`
        } `json:"withdrawals"`
        WithdrawalReviewHours int `json:"withdrawal_review_hours"`
        SettlementMaxDays     int `json:"settlement_max_days"`
        WalletBalance         int64 `json:"wallet_balance"`
        GeneratedAt           time.Time `json:"generated_at"`
}

// settlementPeriod converts raw ledger sums into the public period shape.
func settlementPeriod(sums domain.WalletSums) SettlementPeriod {
        return SettlementPeriod{
                Gross:      sums.Earning,
                Commission: sums.Commission,
                Net:        sums.Earning + sums.Commission + sums.Adjust,
                Adjust:     sums.Adjust,
        }
}

// TeacherSettlementReport builds the بند ۷ report from the signed ledger and
// the withdrawal pipeline. Only TxEarning/TxCommission/TxAdjust rows of the
// teacher's own account feed it, so the numbers always reconcile with the
// wallet transaction list the teacher already sees.
func (uc *WalletUsecase) TeacherSettlementReport(ctx context.Context, userID uint) (*SettlementReport, error) {
        // فقط اساتید گزارش تسویه دارند — پروفایل استاد باید موجود باشد.
        if _, err := uc.teachers.ByUserID(ctx, userID); err != nil {
                return nil, err
        }
        user, err := uc.users.ByID(ctx, userID)
        if err != nil {
                return nil, err
        }

        now := time.Now()
        monthStart := time.Date(now.Year(), now.Month(), 1, 0, 0, 0, 0, now.Location())

        monthSums, err := uc.wallet.SumsForUserSince(ctx, userID, monthStart)
        if err != nil {
                return nil, err
        }
        allSums, err := uc.wallet.SumsForUser(ctx, userID)
        if err != nil {
                return nil, err
        }

        commissionPercent := 15
        if uc.commissionPercent > 0 {
                commissionPercent = uc.commissionPercent
        }
        report := &SettlementReport{
                CommissionPercent: commissionPercent,
                ThisMonth:         settlementPeriod(monthSums),
                AllTime:           settlementPeriod(allSums),
                GeneratedAt:       now,
        }

        withdrawals, err := uc.wallet.WithdrawalsForUser(ctx, userID)
        if err == nil {
                monthAgo := now.AddDate(0, 0, -30)
                for _, w := range withdrawals {
                        if w.Status == domain.WithdrawalPending {
                                report.Withdrawals.PendingAmount += w.Amount
                                report.Withdrawals.PendingCount++
                        }
                        if w.Status == domain.WithdrawalPaid && w.UpdatedAt.After(monthAgo) {
                                report.Withdrawals.PaidLast30Days += w.Amount
                                report.Withdrawals.PaidCount30Days++
                        }
                }
        }
        report.WithdrawalReviewHours = uc.withdrawalReviewHours
        if report.WithdrawalReviewHours <= 0 {
                report.WithdrawalReviewHours = 48
        }
        report.SettlementMaxDays = uc.settlementMaxDays
        if report.SettlementMaxDays <= 0 {
                report.SettlementMaxDays = 7
        }
        report.WalletBalance = user.Wallet
        return report, nil
}
