package http

import (
        "time"

        "github.com/gin-gonic/gin"

        "vodda/backend/internal/config"
        "vodda/backend/internal/domain"
        "vodda/backend/internal/usecase"
)

// ── بند ۱۰ — چرخهٔ عمر جلسه: لغو پله‌ای، جابجایی دوطرفه، اختلاف جلسه ──

// cancelSessionAsLearnerHandler applies the tiered cancellation policy with a
// refund preview, replacing the flat cancel path.
func cancelSessionAsLearnerHandler(sessions *usecase.SessionUsecase) gin.HandlerFunc {
        return func(c *gin.Context) {
                session, preview, err := sessions.CancelAsLearner(c, userID(c), paramID(c))
                if err != nil {
                        fail(c, err)
                        return
                }
                ok(c, gin.H{"session": session, "refund": preview})
        }
}

func cancelSessionAsTeacherHandler(sessions *usecase.SessionUsecase) gin.HandlerFunc {
        return func(c *gin.Context) {
                session, err := sessions.CancelAsTeacher(c, userID(c), paramID(c))
                if err != nil {
                        fail(c, err)
                        return
                }
                ok(c, session)
        }
}

// refundPreviewHandler lets the cancel sheet show the tier BEFORE committing.
func refundPreviewHandler(sessions *usecase.SessionUsecase) gin.HandlerFunc {
        return func(c *gin.Context) {
                s, err := sessions.SessionForCaller(c, userID(c), paramID(c))
                if err != nil {
                        fail(c, err)
                        return
                }
                ok(c, sessions.RefundPreviewFor(s))
        }
}

func proposeRescheduleHandler(sessions *usecase.SessionUsecase) gin.HandlerFunc {
        return func(c *gin.Context) {
                var in struct {
                        NewAt time.Time `json:"new_at" binding:"required"`
                }
                if err := c.ShouldBindJSON(&in); err != nil {
                        fail(c, domain.ErrValidation)
                        return
                }
                session, err := sessions.ProposeReschedule(c, userID(c), paramID(c), in.NewAt)
                if err != nil {
                        fail(c, err)
                        return
                }
                ok(c, session)
        }
}

func respondRescheduleHandler(sessions *usecase.SessionUsecase) gin.HandlerFunc {
        return func(c *gin.Context) {
                var in struct {
                        Accept bool `json:"accept"`
                }
                if err := c.ShouldBindJSON(&in); err != nil {
                        fail(c, domain.ErrValidation)
                        return
                }
                session, err := sessions.RespondReschedule(c, userID(c), paramID(c), in.Accept)
                if err != nil {
                        fail(c, err)
                        return
                }
                ok(c, session)
        }
}

func withdrawRescheduleHandler(sessions *usecase.SessionUsecase) gin.HandlerFunc {
        return func(c *gin.Context) {
                session, err := sessions.WithdrawReschedule(c, userID(c), paramID(c))
                if err != nil {
                        fail(c, err)
                        return
                }
                ok(c, session)
        }
}

func openDisputeHandler(disputes *usecase.DisputeUsecase) gin.HandlerFunc {
        return func(c *gin.Context) {
                var in struct {
                        Reason      string `json:"reason" binding:"required"`
                        Description string `json:"description" binding:"required"`
                }
                if err := c.ShouldBindJSON(&in); err != nil {
                        fail(c, domain.ErrValidation)
                        return
                }
                dispute, err := disputes.OpenDispute(c, userID(c), paramID(c), domain.DisputeReason(in.Reason), in.Description)
                if err != nil {
                        fail(c, err)
                        return
                }
                created(c, dispute)
        }
}

func sessionDisputesHandler(disputes *usecase.DisputeUsecase) gin.HandlerFunc {
        return func(c *gin.Context) {
                list, err := disputes.ForSession(c, userID(c), paramID(c))
                if err != nil {
                        fail(c, err)
                        return
                }
                ok(c, list)
        }
}

func myDisputesHandler(disputes *usecase.DisputeUsecase) gin.HandlerFunc {
        return func(c *gin.Context) {
                list, err := disputes.MyDisputes(c, userID(c), queryInt(c, "limit", 30))
                if err != nil {
                        fail(c, err)
                        return
                }
                ok(c, list)
        }
}

func adminDisputesHandler(disputes *usecase.DisputeUsecase) gin.HandlerFunc {
        return func(c *gin.Context) {
                status := domain.DisputeStatus(c.Query("status"))
                list, total, err := disputes.AdminList(c, status, queryInt(c, "limit", 30), queryInt(c, "offset", 0))
                if err != nil {
                        fail(c, err)
                        return
                }
                okList(c, list, total)
        }
}

func adminResolveDisputeHandler(disputes *usecase.DisputeUsecase) gin.HandlerFunc {
        return func(c *gin.Context) {
                var in struct {
                        Resolution   string `json:"resolution" binding:"required"`
                        RefundAmount int64  `json:"refund_amount"`
                        Compensation int64  `json:"compensation"`
                        TeacherShare int64  `json:"teacher_share"`
                        Reject       bool   `json:"reject"`
                }
                if err := c.ShouldBindJSON(&in); err != nil {
                        fail(c, domain.ErrValidation)
                        return
                }
                dispute, err := disputes.Resolve(c, userID(c), paramID(c), usecase.ResolveInput{
                        Resolution:   in.Resolution,
                        RefundAmount: in.RefundAmount,
                        Compensation: in.Compensation,
                        TeacherShare: in.TeacherShare,
                        Reject:       in.Reject,
                })
                if err != nil {
                        fail(c, err)
                        return
                }
                ok(c, dispute)
        }
}

// ── بند ۷ — تسویه و شفافیت ──

func teacherSettlementHandler(wallet *usecase.WalletUsecase) gin.HandlerFunc {
        return func(c *gin.Context) {
                report, err := wallet.TeacherSettlementReport(c, userID(c))
                if err != nil {
                        fail(c, err)
                        return
                }
                ok(c, report)
        }
}

// platformEconomicsHandler publishes the transparency constants (بند ۷) for
// the public «مدل اقتصادی و شفافیت» page. Values come from the same config the
// billing code uses, so the documented numbers can never drift.
func platformEconomicsHandler(cfg *config.Config) gin.HandlerFunc {
        return func(c *gin.Context) {
                fullHours, halfHours := 12, 4
                if cfg != nil {
                        fullHours, halfHours = cfg.RefundFullHours, cfg.RefundHalfHours
                }
                ok(c, gin.H{
                        "commission_percent":           cfg.PlatformCommissionPercent,
                        "refund_full_hours":            fullHours,
                        "refund_half_hours":            halfHours,
                        "no_show_compensation_percent": cfg.NoShowCompensationPercent,
                        "withdrawal_review_hours":      cfg.WithdrawalReviewHours,
                        "settlement_max_days":          cfg.SettlementMaxDays,
                        "refund_tiers": []gin.H{
                                {"min_hours_before": fullHours, "refund_percent": 100, "title": "بازگشت کامل وجه"},
                                {"min_hours_before": halfHours, "refund_percent": 50, "title": "بازگشت ۵۰٪ + سهم رزرو وقت استاد"},
                                {"min_hours_before": 0, "refund_percent": 0, "title": "بدون بازگشت — کل مبلغ به استاد"},
                        },
                })
        }
}
