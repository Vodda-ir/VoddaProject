package http

import (
	"strconv"
	"strings"

	"github.com/gin-gonic/gin"

	"vodda/backend/internal/domain"
)

// ── بند ۹ — کتابخانهٔ منابع آموزشی ──
//
// فهرست منابع کاملاً عمومی است؛ دسته/نوع/سطح و جست‌وجوی متنی اختیاری‌اند.
// مقادیر خارج از مجموعهٔ مجاز (نوع، سطح و حد نمایش) با خطای اعتبارسنجی
// (۴۰۰) رد می‌شوند و پاسخ همان پوشهٔ استاندارد فهرست‌ها را دارد.

// ListResources فهرست عمومی کتابخانهٔ منابع آموزشی را می‌دهد.
func (h *Handler) ListResources(c *gin.Context) {
	kind := strings.ToLower(strings.TrimSpace(c.Query("kind")))
	if kind != "" && !domain.ValidResourceKind(kind) {
		fail(c, domain.ErrValidation)
		return
	}
	level := strings.ToLower(strings.TrimSpace(c.Query("level")))
	if level != "" && level != domain.ResourceLevelAll && !domain.ValidResourceLevel(level) {
		fail(c, domain.ErrValidation)
		return
	}
	limit := 0
	if raw := c.Query("limit"); raw != "" {
		n, err := strconv.Atoi(raw)
		if err != nil || n < 1 {
			fail(c, domain.ErrValidation)
			return
		}
		limit = n
	}
	resources, err := h.Resources.List(c, domain.ResourceFilter{
		Category: c.Query("category"),
		Kind:     kind,
		Level:    level,
		Query:    c.Query("q"),
		Limit:    limit,
	})
	if err != nil {
		fail(c, err)
		return
	}
	ok(c, gin.H{"resources": resources})
}
