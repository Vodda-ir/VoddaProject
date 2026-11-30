package repository

import (
	"context"
	"strings"

	"gorm.io/gorm"

	"vodda/backend/internal/domain"
)

// resourceRepo پیاده‌سازی گرم کتابخانهٔ منابع آموزشی (بند ۹) است؛ فهرست
// عمومی فقط ردیف‌های منتشرشده را برمی‌گرداند.
type resourceRepo struct{ db *gorm.DB }

// NewResourceRepository builds a domain.ResourceRepository.
func NewResourceRepository(db *gorm.DB) domain.ResourceRepository { return &resourceRepo{db: db} }

// escapeLike کاراکترهای ویژهٔ الگوی LIKE را می‌گریزد تا جست‌وجوی کاربر
// به‌عنوان الگو تفسیر نشود؛ در کوئری با ESCAPE '\' همراه می‌شود.
func escapeLike(s string) string {
	return strings.NewReplacer(`\`, `\\`, `%`, `\%`, `_`, `\_`).Replace(s)
}

// List فهرست منابع منتشرشده را با فیلترهای اختیاری و به ترتیب نمایش
// (منتخب‌ها اول، سپس ترتیب دستی) برمی‌گرداند.
func (r *resourceRepo) List(ctx context.Context, f domain.ResourceFilter) ([]domain.Resource, error) {
	q := r.db.WithContext(ctx).Model(&domain.Resource{}).Where("published = ?", true)
	if f.Category != "" {
		q = q.Where("category = ?", f.Category)
	}
	if f.Kind != "" {
		q = q.Where("kind = ?", f.Kind)
	}
	if f.Level != "" && f.Level != domain.ResourceLevelAll {
		q = q.Where("level = ?", f.Level)
	}
	if query := strings.TrimSpace(f.Query); query != "" {
		pattern := "%" + escapeLike(query) + "%"
		q = q.Where("title LIKE ? ESCAPE '\\' OR description LIKE ? ESCAPE '\\'", pattern, pattern)
	}
	limit, _ := normalizedPage(f.Limit, 0, 60, 100)
	var resources []domain.Resource
	err := q.Order("featured desc, sort_order asc, id asc").Limit(limit).Find(&resources).Error
	return resources, err
}
