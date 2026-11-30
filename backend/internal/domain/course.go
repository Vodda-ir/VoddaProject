package domain

import (
	"context"
	"strconv"
	"strings"
	"time"
)

// ── بند ۳ — ساختار دوره ──
//
// دوره، ساختار آموزشی استاد است (فهرست درس‌ها). در فاز دو پرداخت دوره نداریم؛
// ستون Price برای آینده نگه‌داشته می‌شود و صفر یعنی ساختار رایگان. پیشرفت
// قرآن‌آموز با تیک‌زدن درس‌ها روی CSV شناسهٔ درس‌ها ذخیره می‌شود.

// Allowed course levels.
const (
	CourseLevelBeginner     = "beginner"
	CourseLevelIntermediate = "intermediate"
	CourseLevelAdvanced     = "advanced"
)

// ValidCourseLevel بررسی می‌کند سطح دوره از مجموعهٔ مجاز باشد.
func ValidCourseLevel(level string) bool {
	switch level {
	case CourseLevelBeginner, CourseLevelIntermediate, CourseLevelAdvanced:
		return true
	}
	return false
}

// Course is a structured course authored by a teacher.
type Course struct {
	ID          uint   `gorm:"primaryKey" json:"id"`
	TeacherID   uint   `gorm:"index" json:"teacher_id"`
	Title       string `gorm:"size:160" json:"title"`
	Description string `gorm:"size:1000" json:"description"`
	Category    string `gorm:"size:60;index" json:"category"`
	Level       string `gorm:"size:16" json:"level"` // beginner | intermediate | advanced
	// Published فقط برای استاد تأییدشده مجاز است (قاعدهٔ انتشار بند ۳).
	Published bool      `gorm:"default:false;index" json:"published"`
	Price     int64     `gorm:"default:0" json:"price"`
	CreatedAt time.Time `json:"created_at"`
	UpdatedAt time.Time `json:"updated_at"`

	Teacher *Teacher       `gorm:"foreignKey:TeacherID" json:"teacher,omitempty"`
	Lessons []CourseLesson `gorm:"foreignKey:CourseID" json:"lessons,omitempty"`
}

// CourseLesson is one lesson inside a course; SortOrder ترتیب نمایش را می‌سازد.
type CourseLesson struct {
	ID              uint   `gorm:"primaryKey" json:"id"`
	CourseID        uint   `gorm:"index" json:"course_id"`
	Title           string `gorm:"size:160" json:"title"`
	Description     string `gorm:"size:500" json:"description"`
	DurationMinutes int    `json:"duration_minutes"`
	SortOrder       int    `json:"sort_order"`
}

// CourseEnrollment is a learner's registration in a course plus progress ticks.
// ProgressTicks CSV شناسهٔ درس‌های کامل‌شده است و با Normalize باز می‌شود.
type CourseEnrollment struct {
	ID            uint   `gorm:"primaryKey" json:"id"`
	CourseID      uint   `gorm:"index;uniqueIndex:idx_course_learner,priority:1" json:"course_id"`
	LearnerID     uint   `gorm:"index;uniqueIndex:idx_course_learner,priority:2" json:"learner_id"`
	ProgressTicks string `gorm:"size:1000;default:''" json:"-"`
	TickList      []uint `gorm:"-" json:"completed_lesson_ids"`
	// CompletedAt وقتی ست می‌شود که همهٔ درس‌ها تیک بخورند (تکمیل ۱۰۰٪).
	CompletedAt *time.Time `json:"completed_at,omitempty"`
	CreatedAt   time.Time  `json:"created_at"`
	UpdatedAt   time.Time  `json:"updated_at"`

	Course  *Course `gorm:"foreignKey:CourseID" json:"course,omitempty"`
	Learner *User   `gorm:"foreignKey:LearnerID" json:"learner,omitempty"`
}

// Normalize تیک‌های CSV ذخیره‌شده را به لیست شناسهٔ درس‌ها باز می‌کند.
func (e *CourseEnrollment) Normalize() {
	if e == nil {
		return
	}
	e.TickList = nil
	for _, tick := range strings.Split(e.ProgressTicks, ",") {
		tick = strings.TrimSpace(tick)
		if tick == "" {
			continue
		}
		if id, err := strconv.ParseUint(tick, 10, 64); err == nil && id > 0 {
			e.TickList = append(e.TickList, uint(id))
		}
	}
}

// CourseFilter narrows the public published-course listing.
type CourseFilter struct {
	Category  string
	Level     string
	TeacherID uint
	Limit     int
	Offset    int
}

// CourseRepository persists courses, their lessons and enrollments.
type CourseRepository interface {
	CreateCourse(ctx context.Context, c *Course) error
	UpdateCourse(ctx context.Context, c *Course) error
	// DeleteCourse درس‌ها و ثبت‌نام‌های دوره را در یک تراکنش حذف می‌کند.
	DeleteCourse(ctx context.Context, id uint) error
	CourseByID(ctx context.Context, id uint) (*Course, error)
	CoursesOfTeacher(ctx context.Context, teacherID uint) ([]Course, error)
	PublishedCourses(ctx context.Context, f CourseFilter) ([]Course, int64, error)
	LessonsOf(ctx context.Context, courseID uint) ([]CourseLesson, error)
	// ReplaceLessons فهرست درس‌ها را به‌صورت کامل جایگزین می‌کند.
	ReplaceLessons(ctx context.Context, courseID uint, lessons []CourseLesson) error

	CreateEnrollment(ctx context.Context, e *CourseEnrollment) error
	SaveEnrollment(ctx context.Context, e *CourseEnrollment) error
	Enrollment(ctx context.Context, courseID, learnerID uint) (*CourseEnrollment, error)
	DeleteEnrollment(ctx context.Context, courseID, learnerID uint) error
	EnrollmentsOfCourse(ctx context.Context, courseID uint) ([]CourseEnrollment, error)
	EnrollmentsOfLearner(ctx context.Context, learnerID uint) ([]CourseEnrollment, error)
	CountEnrollments(ctx context.Context, courseID uint) (int64, error)
	// EnrollmentCounts شمار ثبت‌نام هر دوره را در یک کوئری برمی‌گرداند.
	EnrollmentCounts(ctx context.Context, courseIDs []uint) (map[uint]int64, error)
}
