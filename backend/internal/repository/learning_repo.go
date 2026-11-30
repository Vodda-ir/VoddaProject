package repository

import (
	"context"
	"errors"

	"gorm.io/gorm"

	"vodda/backend/internal/domain"
)

// learningRepo پیاده‌سازی گرم بند ۴ است (آزمون تعیین‌سطح + پروفایل یادگیری).
type learningRepo struct{ db *gorm.DB }

// NewLearningRepository builds a domain.LearningRepository.
func NewLearningRepository(db *gorm.DB) domain.LearningRepository { return &learningRepo{db: db} }

// ActiveQuestions سؤال‌های فعال بانک تعیین‌سطح را به ترتیب نمایش می‌دهد.
func (r *learningRepo) ActiveQuestions(ctx context.Context) ([]domain.PlacementQuestion, error) {
	var rows []domain.PlacementQuestion
	err := r.db.WithContext(ctx).
		Where("active = ?", true).
		Order("sort_order asc, id asc").
		Find(&rows).Error
	if err != nil {
		return nil, err
	}
	for i := range rows {
		rows[i].Normalize()
	}
	return rows, nil
}

func (r *learningRepo) CreateAttempt(ctx context.Context, a *domain.PlacementAttempt) error {
	return r.db.WithContext(ctx).Create(a).Error
}

// LatestAttempt آخرین کارنامهٔ کاربر را برمی‌گرداند؛ نبودِ سابقه = ErrNotFound.
func (r *learningRepo) LatestAttempt(ctx context.Context, userID uint) (*domain.PlacementAttempt, error) {
	var row domain.PlacementAttempt
	err := r.db.WithContext(ctx).
		Where("user_id = ?", userID).
		Order("created_at desc, id desc").
		First(&row).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return nil, domain.ErrNotFound
	}
	if err != nil {
		return nil, err
	}
	row.Normalize()
	return &row, nil
}

// AttemptsHistory تاریخچهٔ کارنامه‌ها را از جدید به قدیم محدود می‌کند.
func (r *learningRepo) AttemptsHistory(ctx context.Context, userID uint, limit int) ([]domain.PlacementAttempt, error) {
	if limit <= 0 || limit > 50 {
		limit = 10
	}
	var rows []domain.PlacementAttempt
	err := r.db.WithContext(ctx).
		Where("user_id = ?", userID).
		Order("created_at desc, id desc").
		Limit(limit).Find(&rows).Error
	if err != nil {
		return nil, err
	}
	for i := range rows {
		rows[i].Normalize()
	}
	return rows, nil
}

func (r *learningRepo) ProfileByUser(ctx context.Context, userID uint) (*domain.LearnerLearningProfile, error) {
	var row domain.LearnerLearningProfile
	err := r.db.WithContext(ctx).Where("user_id = ?", userID).First(&row).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return nil, domain.ErrNotFound
	}
	if err != nil {
		return nil, err
	}
	row.Normalize()
	return &row, nil
}

// SaveProfile ردیف پروفایل را می‌سازد یا کامل به‌روز می‌کند؛ Select("*") تضمین
// می‌کند صفرشدن فیلدهای دارای default (مثلاً پاک‌کردن اهداف) هم ذخیره شود.
func (r *learningRepo) SaveProfile(ctx context.Context, p *domain.LearnerLearningProfile) error {
	return r.db.WithContext(ctx).Select("*").Save(p).Error
}
