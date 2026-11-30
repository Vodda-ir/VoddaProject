package repository

import (
	"context"

	"gorm.io/gorm"

	"vodda/backend/internal/domain"
)

// ── SessionDispute (بند ۱۰ — حل اختلاف جلسه) ──

type disputeRepo struct{ db *gorm.DB }

// NewDisputeRepository builds a domain.SessionDisputeRepository.
func NewDisputeRepository(db *gorm.DB) domain.SessionDisputeRepository { return &disputeRepo{db: db} }

func (r *disputeRepo) Create(ctx context.Context, d *domain.SessionDispute) error {
	return r.db.WithContext(ctx).Create(d).Error
}

func (r *disputeRepo) Update(ctx context.Context, d *domain.SessionDispute) error {
	return r.db.WithContext(ctx).Save(d).Error
}

func (r *disputeRepo) ByID(ctx context.Context, id uint) (*domain.SessionDispute, error) {
	var d domain.SessionDispute
	if err := r.db.WithContext(ctx).Preload("Session").First(&d, id).Error; err != nil {
		return nil, recordError(err)
	}
	return &d, nil
}

// ForSession lists every dispute raised on one session, oldest first.
func (r *disputeRepo) ForSession(ctx context.Context, sessionID uint) ([]domain.SessionDispute, error) {
	var disputes []domain.SessionDispute
	err := r.db.WithContext(ctx).
		Where("session_id = ?", sessionID).Order("created_at asc").Find(&disputes).Error
	return disputes, err
}

// ForUser lists disputes opened by one user (both roles).
func (r *disputeRepo) ForUser(ctx context.Context, userID uint, limit int) ([]domain.SessionDispute, error) {
	if limit <= 0 || limit > 100 {
		limit = 30
	}
	var disputes []domain.SessionDispute
	err := r.db.WithContext(ctx).
		Where("opened_by = ?", userID).Order("created_at desc").Limit(limit).Find(&disputes).Error
	return disputes, err
}

// List powers the admin queue with an optional status filter.
func (r *disputeRepo) List(ctx context.Context, status domain.DisputeStatus, limit, offset int) ([]domain.SessionDispute, int64, error) {
	if limit <= 0 || limit > 100 {
		limit = 30
	}
	if offset < 0 {
		offset = 0
	}
	query := r.db.WithContext(ctx).Model(&domain.SessionDispute{})
	if status != "" {
		query = query.Where("status = ?", status)
	}
	var total int64
	if err := query.Count(&total).Error; err != nil {
		return nil, 0, err
	}
	// کوئری تازه برای فهرست — بازاستفادهٔ builder پس از Count، SELECT را خراب می‌کند.
	finder := r.db.WithContext(ctx).Model(&domain.SessionDispute{})
	if status != "" {
		finder = finder.Where("status = ?", status)
	}
	var disputes []domain.SessionDispute
	err := finder.Preload("Session").Order("created_at desc").Limit(limit).Offset(offset).Find(&disputes).Error
	if err != nil {
		return nil, 0, err
	}
	// نام‌های نمایشی بدون join اضافه — کاربران پیشنهاددهنده را یک‌جا می‌خوانیم.
	userIDs := make([]uint, 0, len(disputes))
	for i := range disputes {
		userIDs = append(userIDs, disputes[i].OpenedBy)
	}
	if len(userIDs) > 0 {
		var users []domain.User
		if err := r.db.WithContext(ctx).Where("id IN ?", userIDs).Find(&users).Error; err == nil {
			names := make(map[uint]string, len(users))
			for _, u := range users {
				names[u.ID] = u.Name
			}
			for i := range disputes {
				disputes[i].OpenedByName = names[disputes[i].OpenedBy]
			}
		}
	}
	return disputes, total, nil
}

func (r *disputeRepo) CountOpenByStatus(ctx context.Context) (map[domain.DisputeStatus]int64, error) {
	var rows []struct {
		Status domain.DisputeStatus
		Count  int64
	}
	err := r.db.WithContext(ctx).Model(&domain.SessionDispute{}).
		Select("status, COUNT(*) as count").
		Where("status IN ?", domain.OpenDisputes()).
		Group("status").Scan(&rows).Error
	if err != nil {
		return nil, err
	}
	result := make(map[domain.DisputeStatus]int64, len(rows))
	for _, row := range rows {
		result[row.Status] = row.Count
	}
	return result, nil
}
