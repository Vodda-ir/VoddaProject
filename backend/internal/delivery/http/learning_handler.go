package http

import (
	"github.com/gin-gonic/gin"

	"vodda/backend/internal/domain"
	"vodda/backend/internal/usecase"
)

// ── بند ۴ — آزمون تعیین‌سطح و پروفایل یادگیری ──
//
// همهٔ مسیرها احراز هویت می‌خواهند و فقط به دادهٔ خود فراخوان دسترسی دارند.

// PlacementStatus وضعیت آزمون تعیین‌سطح فراخوان را می‌دهد؛ وقتی مجاز به آزمون
// نباشد سؤال‌ها null و next_allowed_at زمان مجاز بعدی است.
func (h *Handler) PlacementStatus(c *gin.Context) {
	res, err := h.Learning.PlacementStatus(c, userID(c))
	if err != nil {
		fail(c, err)
		return
	}
	ok(c, res)
}

// SubmitPlacement پاسخ‌های آزمون را می‌گیرد و سمت سرور تصحیح می‌کند؛ پاسخ خالی
// ۴۰۰ می‌گیرد و تلاش زودتر از پنجرهٔ ۷روزه ۴۰۹ می‌گیرد.
func (h *Handler) SubmitPlacement(c *gin.Context) {
	var in struct {
		Answers []usecase.PlacementAnswer `json:"answers"`
	}
	if err := c.ShouldBindJSON(&in); err != nil {
		fail(c, domain.ErrValidation)
		return
	}
	res, err := h.Learning.SubmitPlacement(c, userID(c), in.Answers)
	if err != nil {
		fail(c, err)
		return
	}
	ok(c, res)
}

// LearningProfile گزارش یادگیری فراخوان را می‌دهد: پروفایل، کارنامهٔ اخیر،
// تاریخچه و آمار جلسات.
func (h *Handler) LearningProfile(c *gin.Context) {
	report, err := h.Learning.LearningReport(c, userID(c))
	if err != nil {
		fail(c, err)
		return
	}
	ok(c, report)
}

// UpdateLearningProfile اهداف، علاقه‌مندی‌ها و هدف هفتگی را ذخیره می‌کند؛
// فیلدِ حذف‌شده از بدنه دست‌نخورده می‌ماند.
func (h *Handler) UpdateLearningProfile(c *gin.Context) {
	var in struct {
		Goals               *[]string `json:"goals"`
		Interests           *[]string `json:"interests"`
		WeeklyTargetMinutes *int      `json:"weekly_target_minutes"`
	}
	if err := c.ShouldBindJSON(&in); err != nil {
		fail(c, domain.ErrValidation)
		return
	}
	report, err := h.Learning.UpdateGoals(c, userID(c), usecase.GoalsUpdate{
		Goals:               in.Goals,
		Interests:           in.Interests,
		WeeklyTargetMinutes: in.WeeklyTargetMinutes,
	})
	if err != nil {
		fail(c, err)
		return
	}
	ok(c, report)
}
