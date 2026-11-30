package http

import (
	"github.com/gin-gonic/gin"

	"vodda/backend/internal/domain"
	"vodda/backend/internal/usecase"
)

// ── بند ۳ — ساختار دوره ──
//
// فهرست و صفحهٔ دوره عمومی‌اند (با احراز اختیاری برای نشان‌دادن پیشرفت)،
// ثبت‌نام/پیشرفت از سمت قرآن‌آموز احراز هویت می‌خواهد و مدیریت دوره‌ها فقط
// با استاد (یا ادمین) ممکن است.

// ListCourses فهرست عمومی دوره‌های منتشرشده با فیلترهای اختیاری است.
func (h *Handler) ListCourses(c *gin.Context) {
	courses, err := h.Course.ListCourses(c, c.Query("category"), c.Query("level"), uint(queryInt(c, "teacher_id", 0)))
	if err != nil {
		fail(c, err)
		return
	}
	ok(c, gin.H{"courses": courses})
}

// CourseDetail صفحهٔ دوره را می‌دهد؛ برای فراخوانِ احرازشدهِ ثبت‌نام‌شده،
// پیشرفت او هم برمی‌گردد و در غیر این صورت enrollment تهی است.
func (h *Handler) CourseDetail(c *gin.Context) {
	res, err := h.Course.CourseDetail(c, paramID(c), userID(c))
	if err != nil {
		fail(c, err)
		return
	}
	ok(c, res)
}

// EnrollCourse قرآن‌آموز را در دوره ثبت‌نام می‌کند (idempotent).
func (h *Handler) EnrollCourse(c *gin.Context) {
	res, err := h.Course.Enroll(c, userID(c), paramID(c))
	if err != nil {
		fail(c, err)
		return
	}
	ok(c, gin.H{"enrollment": res})
}

// LeaveCourse ثبت‌نام قرآن‌آموز را از دوره حذف می‌کند.
func (h *Handler) LeaveCourse(c *gin.Context) {
	if err := h.Course.LeaveCourse(c, userID(c), paramID(c)); err != nil {
		fail(c, err)
		return
	}
	ok(c, gin.H{"ok": true})
}

// ToggleLessonProgress تیک یک درس دوره را می‌زند یا برمی‌دارد.
func (h *Handler) ToggleLessonProgress(c *gin.Context) {
	var in struct {
		LessonID uint `json:"lesson_id" binding:"required"`
		Done     bool `json:"done"`
	}
	if err := c.ShouldBindJSON(&in); err != nil {
		fail(c, domain.ErrValidation)
		return
	}
	res, err := h.Course.ToggleProgress(c, userID(c), paramID(c), in.LessonID, in.Done)
	if err != nil {
		fail(c, err)
		return
	}
	ok(c, gin.H{"enrollment": res})
}

// MyEnrollments فهرست ثبت‌نام‌های قرآن‌آموز با پیشرفت هر دوره است.
func (h *Handler) MyEnrollments(c *gin.Context) {
	items, err := h.Course.MyEnrollments(c, userID(c))
	if err != nil {
		fail(c, err)
		return
	}
	ok(c, gin.H{"enrollments": items})
}

// TeacherCourses فهرست دوره‌های استاد فراخوان (منتشرشده و پیش‌نویس) است.
func (h *Handler) TeacherCourses(c *gin.Context) {
	items, err := h.Course.MyCourses(c, userID(c))
	if err != nil {
		fail(c, err)
		return
	}
	ok(c, gin.H{"courses": items})
}

// CreateCourse دورهٔ جدیدی برای استاد فراخوان می‌سازد.
func (h *Handler) CreateCourse(c *gin.Context) {
	var in usecase.CourseInput
	if err := c.ShouldBindJSON(&in); err != nil {
		fail(c, domain.ErrValidation)
		return
	}
	course, err := h.Course.CreateCourse(c, userID(c), in)
	if err != nil {
		fail(c, err)
		return
	}
	ok(c, gin.H{"course": course})
}

// UpdateCourse دورهٔ استاد را با جایگزینی کامل درس‌ها به‌روز می‌کند.
func (h *Handler) UpdateCourse(c *gin.Context) {
	var in usecase.CourseInput
	if err := c.ShouldBindJSON(&in); err != nil {
		fail(c, domain.ErrValidation)
		return
	}
	course, err := h.Course.UpdateCourse(c, userID(c), paramID(c), in)
	if err != nil {
		fail(c, err)
		return
	}
	ok(c, gin.H{"course": course})
}

// DeleteCourse دورهٔ استاد را با درس‌ها و ثبت‌نام‌ها حذف می‌کند.
func (h *Handler) DeleteCourse(c *gin.Context) {
	if err := h.Course.DeleteCourse(c, userID(c), paramID(c)); err != nil {
		fail(c, err)
		return
	}
	ok(c, gin.H{"ok": true})
}

// CourseEnrollees فهرست ثبت‌نام‌شدگان دورهٔ خود استاد با پیشرفت است.
func (h *Handler) CourseEnrollees(c *gin.Context) {
	items, err := h.Course.CourseEnrollees(c, userID(c), paramID(c))
	if err != nil {
		fail(c, err)
		return
	}
	ok(c, gin.H{"enrollments": items})
}
