package usecase

import (
	"context"
	"testing"

	"vodda/backend/internal/domain"
)

type idemPaymentOrderStore struct {
	domain.PaymentOrderStore
	existing *domain.PaymentOrder
}

func (s *idemPaymentOrderStore) ByIdempotencyKey(_ context.Context, _ uint, _ string) (*domain.PaymentOrder, error) {
	if s.existing != nil {
		return s.existing, nil
	}
	return nil, domain.ErrNotFound
}

func TestCreateTopupIdempotencyReturnsExistingOrder(t *testing.T) {
	existing := &domain.PaymentOrder{ID: 9, UserID: 7, ResNum: "VODDA-1", Token: "bank-token", Amount: 50000, Status: domain.PaymentPending}
	uc := &PaymentUsecase{payments: &idemPaymentOrderStore{existing: existing}}

	result, err := uc.CreateTopup(context.Background(), 7, 50000, "", "key-1")
	if err != nil {
		t.Fatalf("CreateTopup returned error: %v", err)
	}
	if result.ResNum != "VODDA-1" || result.Token != "bank-token" || result.Amount != 50000 {
		t.Fatalf("expected existing order result, got %+v", result)
	}
}
