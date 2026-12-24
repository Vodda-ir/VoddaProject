package usecase

import (
	"context"
	"testing"

	"vodda/backend/internal/domain"
)

type captureTeacherRepository struct {
	domain.TeacherRepository
	got domain.TeacherFilter
}

func (r *captureTeacherRepository) List(_ context.Context, f domain.TeacherFilter) ([]domain.Teacher, int64, error) {
	r.got = f
	return nil, 0, nil
}

func TestSearchPrioritizesAvailableAndPublicOnly(t *testing.T) {
	repo := &captureTeacherRepository{}
	uc := &TeacherUsecase{teachers: repo}

	if _, _, err := uc.Search(context.Background(), domain.TeacherFilter{}); err != nil {
		t.Fatalf("Search returned error: %v", err)
	}
	if !repo.got.PrioritizeAvailable {
		t.Fatal("expected public search to prioritize available teachers")
	}
	if repo.got.Status != domain.TeacherApproved || !repo.got.PublicOnly {
		t.Fatalf("expected approved public-only filter, got %+v", repo.got)
	}
}

func TestSearchKeepsCallerAvailableOnlyFilter(t *testing.T) {
	repo := &captureTeacherRepository{}
	uc := &TeacherUsecase{teachers: repo}

	_, _, err := uc.Search(context.Background(), domain.TeacherFilter{AvailableOnly: true})
	if err != nil {
		t.Fatalf("Search returned error: %v", err)
	}
	if !repo.got.AvailableOnly {
		t.Fatal("expected caller's AvailableOnly filter to be preserved")
	}
}
