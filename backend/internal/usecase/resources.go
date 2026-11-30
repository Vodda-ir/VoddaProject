package usecase

import (
	"context"

	"vodda/backend/internal/domain"
)

// ── بند ۹ — کتابخانهٔ منابع آموزشی ──
//
// فهرست منابع منتخب عمومی است و احراز هویت نمی‌خواهد؛ usecase فقط فیلترها
// را نرمال‌سازی می‌کند و خواندن را به مخزن می‌سپارد.

// ResourceUsecase serves the public resource library listing (بند ۹).
type ResourceUsecase struct {
	repo domain.ResourceRepository
}

// NewResourceUsecase builds a ResourceUsecase.
func NewResourceUsecase(r domain.ResourceRepository) *ResourceUsecase {
	return &ResourceUsecase{repo: r}
}

// List فهرست عمومی منابع را با فیلترهای نرمال‌شده برمی‌گرداند.
func (uc *ResourceUsecase) List(ctx context.Context, f domain.ResourceFilter) ([]domain.Resource, error) {
	f.Normalize()
	return uc.repo.List(ctx, f)
}
