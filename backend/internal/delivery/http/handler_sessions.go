package http

import (
	"errors"
	"io"
	"time"
	"vodda/backend/internal/domain"
	"vodda/backend/internal/usecase"

	"github.com/gin-gonic/gin"
)

func (h *Handler) Book(c *gin.Context) {
	var in struct {
		TeacherID       uint   `json:"teacher_id" binding:"required"`
		ServiceID       uint   `json:"service_id" binding:"required"`
		ScheduledAt     string `json:"scheduled_at" binding:"required"`
		Note            string `json:"note"`
		PaymentMethod   string `json:"payment_method"`
		ReturnTo        string `json:"return_to"`
		Instant         bool   `json:"instant"`
		InPersonPlace   string `json:"in_person_place"`
		InPersonAddress string `json:"in_person_address"`
	}
	if err := c.ShouldBindJSON(&in); err != nil {
		fail(c, domain.ErrValidation)
		return
	}
	at, err := time.Parse(time.RFC3339, in.ScheduledAt)
	if err != nil {
		fail(c, domain.ErrValidation)
		return
	}
	result, err := h.Session.Book(c, userID(c), usecase.BookInput{
		TeacherID:       in.TeacherID,
		ServiceID:       in.ServiceID,
		ScheduledAt:     at,
		Note:            in.Note,
		PaymentMethod:   in.PaymentMethod,
		ReturnPath:      in.ReturnTo,
		Instant:         in.Instant,
		InPersonPlace:   in.InPersonPlace,
		InPersonAddress: in.InPersonAddress,
	})
	if err != nil {
		fail(c, err)
		return
	}
	created(c, result)
}

// PaySession re-opens the gateway checkout for a booking still awaiting
// payment (the learner closed the browser or the session expired mid-flow).
// return_to optionally selects the universal app landing path.
func (h *Handler) PaySession(c *gin.Context) {
	var in struct {
		ReturnTo string `json:"return_to"`
	}
	_ = c.ShouldBindJSON(&in) // an empty body is fine; return_to stays optional
	payment, err := h.Session.BookingPayment(c, userID(c), paramID(c), in.ReturnTo)
	if err != nil {
		fail(c, err)
		return
	}
	ok(c, payment)
}

func (h *Handler) MySessions(c *gin.Context) {
	sessions, err := h.Session.LearnerSessions(c, userID(c), c.Query("when"))
	if err != nil {
		fail(c, err)
		return
	}
	ok(c, sessions)
}

func (h *Handler) CancelSession(c *gin.Context) {
	session, err := h.Session.Cancel(c, userID(c), paramID(c))
	if err != nil {
		fail(c, err)
		return
	}
	ok(c, session)
}

// AbandonSession صرف‌نظرِ قرآن‌آموز از رزروی که در انتظار پرداخت درگاه مانده —
// بدون جابه‌جایی مالی (هیچ مبلغی پرداخت نشده) و با آزادسازی فوری فراخوان.
func (h *Handler) AbandonSession(c *gin.Context) {
	session, err := h.Session.AbandonAwaitingSession(c, userID(c), paramID(c))
	if err != nil {
		fail(c, err)
		return
	}
	ok(c, session)
}

func (h *Handler) TeacherSessions(c *gin.Context) {
	var statuses []domain.SessionStatus
	switch c.Query("when") {
	case "pending":
		statuses = []domain.SessionStatus{domain.SessionPending}
	case "upcoming":
		statuses = []domain.SessionStatus{domain.SessionPending, domain.SessionConfirmed}
	case "past":
		statuses = []domain.SessionStatus{domain.SessionDone, domain.SessionCanceled}
	}
	sessions, err := h.Session.TeacherSessions(c, userID(c), statuses)
	if err != nil {
		fail(c, err)
		return
	}
	ok(c, sessions)
}

func (h *Handler) AcceptSession(c *gin.Context) {
	session, err := h.Session.Accept(c, userID(c), paramID(c))
	if err != nil {
		fail(c, err)
		return
	}
	ok(c, session)
}

func (h *Handler) RejectSession(c *gin.Context) {
	var in struct {
		Reason string `json:"reason"`
	}
	if err := c.ShouldBindJSON(&in); err != nil && !errors.Is(err, io.EOF) {
		fail(c, domain.ErrValidation)
		return
	}
	session, err := h.Session.Reject(c, userID(c), paramID(c), in.Reason)
	if err != nil {
		fail(c, err)
		return
	}
	ok(c, session)
}

func (h *Handler) CompleteSession(c *gin.Context) {
	session, err := h.Session.Complete(c, userID(c), paramID(c))
	if err != nil {
		fail(c, err)
		return
	}
	ok(c, session)
}

func (h *Handler) Rate(c *gin.Context) {
	var in struct {
		SessionID        uint   `json:"session_id" binding:"required"`
		Rating           int    `json:"rating" binding:"required"`
		QualityScore     int    `json:"quality_score"`
		PunctualityScore int    `json:"punctuality_score"`
		InteractionScore int    `json:"interaction_score"`
		Text             string `json:"text"`
	}
	if err := c.ShouldBindJSON(&in); err != nil {
		fail(c, domain.ErrValidation)
		return
	}
	// سازگاری نسخه‌های قدیمی اپ: اگر سه نمرهٔ عوامل نیامده باشد، نمرهٔ کلی
	// جای آن‌ها می‌نشیند تا هیچ کلاینت به‌روزنشده هنگام امتیازدهی خطا نگیرد.
	if in.QualityScore == 0 {
		in.QualityScore = in.Rating
	}
	if in.PunctualityScore == 0 {
		in.PunctualityScore = in.Rating
	}
	if in.InteractionScore == 0 {
		in.InteractionScore = in.Rating
	}
	review, err := h.Review.Rate(c, userID(c), usecase.RateInput{
		SessionID:        in.SessionID,
		Rating:           in.Rating,
		QualityScore:     in.QualityScore,
		PunctualityScore: in.PunctualityScore,
		InteractionScore: in.InteractionScore,
		Text:             in.Text,
	})
	if err != nil {
		fail(c, err)
		return
	}
	created(c, review)
}
