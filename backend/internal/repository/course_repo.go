package repository

import (
	"context"
	"errors"

	"gorm.io/gorm"

	"vodda/backend/internal/domain"
)

// courseRepo پیاده‌سازی گرم بند ۳ است (ساختار دوره + ثبت‌نام و پیشرفت).
type courseRepo struct{ db *gorm.DB }

// NewCourseRepository builds a domain.CourseRepository.
func NewCourseRepository(db *gorm.DB) domain.CourseRepository { return &courseRepo{db: db} }

// lessonsPreload درس‌ها را به ترتیب نمایش preload می‌کند.
func lessonsPreload(db *gorm.DB) *gorm.DB { return db.Order("sort_order asc, id asc") }

func (r *courseRepo) CreateCourse(ctx context.Context, c *domain.Course) error {
	return r.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		if err := tx.Omit("Lessons", "Teacher").Create(c).Error; err != nil {
			return err
		}
		for i := range c.Lessons {
			c.Lessons[i].ID = 0
			c.Lessons[i].CourseID = c.ID
		}
		if len(c.Lessons) == 0 {
			return nil
		}
		return tx.Create(&c.Lessons).Error
	})
}

func (r *courseRepo) UpdateCourse(ctx context.Context, c *domain.Course) error {
	return r.db.WithContext(ctx).Omit("Lessons", "Teacher").Save(c).Error
}

// DeleteCourse درس‌ها و ثبت‌نام‌های دوره را در یک تراکنش همراه خود دوره حذف می‌کند.
func (r *courseRepo) DeleteCourse(ctx context.Context, id uint) error {
	return r.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		if err := tx.Where("course_id = ?", id).Delete(&domain.CourseEnrollment{}).Error; err != nil {
			return err
		}
		if err := tx.Where("course_id = ?", id).Delete(&domain.CourseLesson{}).Error; err != nil {
			return err
		}
		result := tx.Delete(&domain.Course{}, id)
		if result.Error != nil {
			return result.Error
		}
		if result.RowsAffected == 0 {
			return domain.ErrNotFound
		}
		return nil
	})
}

func (r *courseRepo) CourseByID(ctx context.Context, id uint) (*domain.Course, error) {
	var c domain.Course
	err := r.db.WithContext(ctx).
		Preload("Lessons", lessonsPreload).
		Preload("Teacher.User").
		First(&c, id).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return nil, domain.ErrNotFound
	}
	if err != nil {
		return nil, err
	}
	return &c, nil
}

// CoursesOfTeacher همهٔ دوره‌های استاد (منتشرشده و پیش‌نویس) را می‌دهد.
func (r *courseRepo) CoursesOfTeacher(ctx context.Context, teacherID uint) ([]domain.Course, error) {
	var courses []domain.Course
	err := r.db.WithContext(ctx).
		Preload("Lessons", lessonsPreload).
		Where("teacher_id = ?", teacherID).
		Order("created_at desc, id desc").
		Find(&courses).Error
	return courses, err
}

// PublishedCourses فهرست عمومی دوره‌های منتشرشده با فیلترهای اختیاری است.
func (r *courseRepo) PublishedCourses(ctx context.Context, f domain.CourseFilter) ([]domain.Course, int64, error) {
	q := r.db.WithContext(ctx).Model(&domain.Course{}).Where("published = ?", true)
	if f.Category != "" {
		q = q.Where("category = ?", f.Category)
	}
	if f.Level != "" {
		q = q.Where("level = ?", f.Level)
	}
	if f.TeacherID > 0 {
		q = q.Where("teacher_id = ?", f.TeacherID)
	}
	var total int64
	if err := q.Count(&total).Error; err != nil {
		return nil, 0, err
	}
	limit, offset := normalizedPage(f.Limit, f.Offset, 50, 200)
	var courses []domain.Course
	err := q.Preload("Lessons", lessonsPreload).Preload("Teacher.User").
		Order("created_at desc, id desc").
		Limit(limit).Offset(offset).Find(&courses).Error
	return courses, total, err
}

func (r *courseRepo) LessonsOf(ctx context.Context, courseID uint) ([]domain.CourseLesson, error) {
	var lessons []domain.CourseLesson
	err := r.db.WithContext(ctx).
		Where("course_id = ?", courseID).
		Order("sort_order asc, id asc").
		Find(&lessons).Error
	return lessons, err
}

// ReplaceLessons فهرست درس‌ها را کامل جایگزین می‌کند؛ ترتیب ورودی SortOrder می‌شود.
func (r *courseRepo) ReplaceLessons(ctx context.Context, courseID uint, lessons []domain.CourseLesson) error {
	return r.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		if err := tx.Where("course_id = ?", courseID).Delete(&domain.CourseLesson{}).Error; err != nil {
			return err
		}
		for i := range lessons {
			lessons[i].ID = 0
			lessons[i].CourseID = courseID
			lessons[i].SortOrder = i + 1
		}
		if len(lessons) == 0 {
			return nil
		}
		return tx.Create(&lessons).Error
	})
}

func (r *courseRepo) CreateEnrollment(ctx context.Context, e *domain.CourseEnrollment) error {
	// ایندکس یکتای (course_id, learner_id) ثبت‌نام تکراری را در پایگاه داده رد می‌کند.
	return r.db.WithContext(ctx).Create(e).Error
}

// SaveEnrollment پیشرفت را کامل به‌روز می‌کند؛ Select("*") پاک‌شدن کامل تیک‌ها
// (CSV خالی) و CompletedAt تهی را هم ذخیره می‌کند.
func (r *courseRepo) SaveEnrollment(ctx context.Context, e *domain.CourseEnrollment) error {
	return r.db.WithContext(ctx).Select("*").Omit("Course", "Learner").Save(e).Error
}

func (r *courseRepo) Enrollment(ctx context.Context, courseID, learnerID uint) (*domain.CourseEnrollment, error) {
	var e domain.CourseEnrollment
	err := r.db.WithContext(ctx).
		Where("course_id = ? AND learner_id = ?", courseID, learnerID).
		First(&e).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return nil, domain.ErrNotFound
	}
	if err != nil {
		return nil, err
	}
	e.Normalize()
	return &e, nil
}

func (r *courseRepo) DeleteEnrollment(ctx context.Context, courseID, learnerID uint) error {
	result := r.db.WithContext(ctx).
		Where("course_id = ? AND learner_id = ?", courseID, learnerID).
		Delete(&domain.CourseEnrollment{})
	if result.Error != nil {
		return result.Error
	}
	if result.RowsAffected == 0 {
		return domain.ErrNotFound
	}
	return nil
}

// EnrollmentsOfCourse ثبت‌نام‌های یک دوره را همراه اطلاعات قرآن‌آموز می‌دهد.
func (r *courseRepo) EnrollmentsOfCourse(ctx context.Context, courseID uint) ([]domain.CourseEnrollment, error) {
	var rows []domain.CourseEnrollment
	err := r.db.WithContext(ctx).
		Preload("Learner").
		Where("course_id = ?", courseID).
		Order("created_at asc, id asc").
		Limit(500).
		Find(&rows).Error
	if err != nil {
		return nil, err
	}
	for i := range rows {
		rows[i].Normalize()
	}
	return rows, nil
}

// EnrollmentsOfLearner ثبت‌نام‌های کاربر را همراه دوره، درس‌ها و استاد می‌دهد.
func (r *courseRepo) EnrollmentsOfLearner(ctx context.Context, learnerID uint) ([]domain.CourseEnrollment, error) {
	var rows []domain.CourseEnrollment
	err := r.db.WithContext(ctx).
		Preload("Course.Lessons", lessonsPreload).
		Preload("Course.Teacher.User").
		Where("learner_id = ?", learnerID).
		Order("created_at desc, id desc").
		Limit(200).
		Find(&rows).Error
	if err != nil {
		return nil, err
	}
	for i := range rows {
		rows[i].Normalize()
	}
	return rows, nil
}

func (r *courseRepo) CountEnrollments(ctx context.Context, courseID uint) (int64, error) {
	var n int64
	err := r.db.WithContext(ctx).Model(&domain.CourseEnrollment{}).
		Where("course_id = ?", courseID).
		Count(&n).Error
	return n, err
}

// EnrollmentCounts شمار ثبت‌نام هر دوره را در یک کوئری گروه‌بندی‌شده می‌دهد.
func (r *courseRepo) EnrollmentCounts(ctx context.Context, courseIDs []uint) (map[uint]int64, error) {
	if len(courseIDs) == 0 {
		return map[uint]int64{}, nil
	}
	var rows []struct {
		CourseID uint
		Total    int64
	}
	if err := r.db.WithContext(ctx).Model(&domain.CourseEnrollment{}).
		Select("course_id, COUNT(*) as total").
		Where("course_id IN ?", courseIDs).
		Group("course_id").
		Scan(&rows).Error; err != nil {
		return nil, err
	}
	counts := make(map[uint]int64, len(rows))
	for _, row := range rows {
		counts[row.CourseID] = row.Total
	}
	return counts, nil
}
