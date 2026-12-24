package usecase

import (
	"context"
	"time"
	"vodda/backend/internal/domain"
)

// BookingPayment re-initiates the gateway payment for a session that is still
// awaiting payment (e.g. the learner closed the browser mid-checkout).
func (uc *SessionUsecase) BookingPayment(ctx context.Context, learnerID, sessionID uint, returnPath string) (*TopupResult, error) {
	uc.cancelExpiredAwaiting(ctx)
	s, err := uc.sessions.ByID(ctx, sessionID)
	if err != nil {
		return nil, err
	}
	if s.LearnerID != learnerID {
		return nil, domain.ErrForbidden
	}
	if s.Status != domain.SessionAwaitingPayment {
		return nil, domain.ErrConflict
	}
	if uc.payments == nil {
		return nil, domain.ErrForbidden
	}
	learner, err := uc.users.ByID(ctx, learnerID)
	if err != nil {
		return nil, err
	}
	if !learner.Active {
		return nil, domain.ErrForbidden
	}
	_ = uc.financialFailStaleOrders(ctx, s.ID)
	return uc.payments.CreateBookingPayment(ctx, learner, s, returnPath)
}

// cancelExpiredAwaiting lazily frees slots abandoned during checkout.
func (uc *SessionUsecase) cancelExpiredAwaiting(ctx context.Context) {
	if uc.financial == nil {
		return
	}
	if _, err := uc.financial.CancelExpiredAwaitingSessions(ctx, time.Now().Add(-AwaitingPaymentWindow)); err != nil {
		_ = err
	}
}

func (uc *SessionUsecase) cancelAwaitingSession(ctx context.Context, sessionID uint, reason string) {
	if uc.financial == nil {
		return
	}
	if err := uc.financial.CancelBookingSession(ctx, sessionID, reason); err != nil {
		_ = err
	}
}

func (uc *SessionUsecase) financialFailStaleOrders(ctx context.Context, sessionID uint) error {
	if uc.financial == nil {
		return nil
	}
	return uc.financial.FailPendingBookingOrders(ctx, sessionID, "سفارش جدیدی برای این جلسه صادر شد")
}

func (uc *SessionUsecase) refund(ctx context.Context, s *domain.Session) error {
	if err := uc.users.AddWallet(ctx, s.LearnerID, s.Price); err != nil {
		return err
	}
	if err := uc.wallet.AddTx(ctx, &domain.Transaction{
		UserID: s.LearnerID, Type: domain.TxCharge,
		Title: "بازگشت وجه جلسه: " + s.Title, Amount: s.Price, RefID: s.ID,
	}); err != nil {
		_ = uc.users.AddWallet(ctx, s.LearnerID, -s.Price)
		return err
	}
	return nil
}

func (uc *SessionUsecase) cancelUnfundedSession(ctx context.Context, s *domain.Session) {
	s.Status = domain.SessionCanceled
	s.RejectNote = "خطا در رزرو وجه"
	_ = uc.sessions.Update(ctx, s)
}
