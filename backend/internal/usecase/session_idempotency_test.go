package usecase

import (
	"context"
	"testing"

	"vodda/backend/internal/domain"
)

type idemSessionRepository struct {
	domain.SessionRepository
	existing   *domain.Session
	gotLearner uint
	gotKey     string
}

func (r *idemSessionRepository) ByIdempotencyKey(_ context.Context, learnerID uint, key string) (*domain.Session, error) {
	r.gotLearner = learnerID
	r.gotKey = key
	if r.existing != nil {
		return r.existing, nil
	}
	return nil, domain.ErrNotFound
}

func TestBookIdempotencyKeyReturnsOriginalSession(t *testing.T) {
	existing := &domain.Session{ID: 42, LearnerID: 7, Status: domain.SessionPending}
	repo := &idemSessionRepository{existing: existing}
	uc := &SessionUsecase{sessions: repo}

	result, err := uc.Book(context.Background(), 7, BookInput{IdempotencyKey: "  retry-key-1  "})
	if err != nil {
		t.Fatalf("Book returned error: %v", err)
	}
	if result == nil || result.Session == nil || result.Session.ID != 42 {
		t.Fatalf("expected original session 42, got %+v", result)
	}
	if repo.gotLearner != 7 || repo.gotKey != "retry-key-1" {
		t.Fatalf("lookup used learner=%d key=%q, want learner=7 key=%q", repo.gotLearner, repo.gotKey, "retry-key-1")
	}
}
