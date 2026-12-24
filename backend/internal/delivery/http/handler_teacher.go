package http

import (
	"strings"
	"vodda/backend/internal/domain"
	"vodda/backend/internal/usecase"

	"github.com/gin-gonic/gin"
)

func (h *Handler) SearchTeachers(c *gin.Context) {
	f := domain.TeacherFilter{
		Query: c.Query("q"), Field: c.Query("field"), City: c.Query("city"),
		Limit: queryInt(c, "limit", 20), Offset: queryInt(c, "offset", 0),
		OfficialServiceID: uint(queryInt(c, "official_service_id", 0)),
	}
	if g := c.Query("female"); g != "" {
		if g != "true" && g != "false" && g != "1" && g != "0" {
			fail(c, domain.ErrValidation)
			return
		}
		value := g == "true" || g == "1"
		f.Female = &value
	}
	teachers, total, err := h.Teacher.Search(c, f)
	if err != nil {
		fail(c, err)
		return
	}
	okList(c, teachers, total)
}

func (h *Handler) GetTeacher(c *gin.Context) {
	t, reviews, err := h.Teacher.Get(c, paramID(c))
	if err != nil {
		fail(c, err)
		return
	}
	// بند ۶ — پروفایل چندعاملی عمومی استاد (کیفیت/وقت/تعامل).
	breakdown, err := h.Teacher.RatingBreakdownOf(c, paramID(c))
	if err != nil {
		fail(c, err)
		return
	}
	// بند ۵ — آمار زندهٔ پروفایل استاد: میانگین عوامل، عضویت از و نرخ تکمیل.
	stats, err := h.Teacher.ProfileStats(c, t)
	if err != nil {
		fail(c, err)
		return
	}
	ok(c, gin.H{"teacher": t, "reviews": reviews, "rating_breakdown": breakdown, "stats": stats})
}

func (h *Handler) TeacherWorkTimes(c *gin.Context) {
	workTimes, err := h.Teacher.WorkTimes(c, paramID(c))
	if err != nil {
		fail(c, err)
		return
	}
	ok(c, workTimes)
}

func (h *Handler) MyTeacher(c *gin.Context) {
	t, err := h.Teacher.Mine(c, userID(c))
	if err != nil {
		fail(c, err)
		return
	}
	ok(c, t)
}

// ResubmitTeacher returns a rejected teacher profile to the moderation queue.
func (h *Handler) ResubmitTeacher(c *gin.Context) {
	t, err := h.Teacher.ResubmitMine(c, userID(c))
	if err != nil {
		fail(c, err)
		return
	}
	ok(c, t)
}

func (h *Handler) UpdateMyTeacher(c *gin.Context) {
	var in struct {
		Field     string   `json:"field"`
		Tag       string   `json:"tag"`
		Level     string   `json:"level"`
		City      string   `json:"city"`
		Bio       string   `json:"bio"`
		Skills    []string `json:"skills"`
		Price30   int64    `json:"price30"`
		Price60   int64    `json:"price60"`
		Available *bool    `json:"available"`
		// کلیدهای سریع داشبورد استاد — جلسهٔ فوری و جلسات رایگان.
		InstantEnabled *bool `json:"instant_enabled"`
		FreeEnabled    *bool `json:"free_enabled"`
		// ── بند ۵ — پروفایل استاد نسخهٔ دو ──
		Education       string   `json:"education"`
		Certificates    []string `json:"certificates"`
		ExperienceYears int      `json:"experience_years"`
		Languages       []string `json:"languages"`
		IntroVideoURL   string   `json:"intro_video_url"`
		TeachingStyle   string   `json:"teaching_style"`
	}
	if err := c.ShouldBindJSON(&in); err != nil {
		fail(c, domain.ErrValidation)
		return
	}
	t, err := h.Teacher.UpdateMine(c, userID(c), usecase.BecomeTeacherInput{
		Field: in.Field, Tag: in.Tag, Level: in.Level, City: in.City,
		Bio: in.Bio, Skills: in.Skills, Price30: in.Price30, Price60: in.Price60,
		Available: in.Available, InstantEnabled: in.InstantEnabled, FreeEnabled: in.FreeEnabled,
		Education: in.Education, Certificates: in.Certificates,
		ExperienceYears: in.ExperienceYears, Languages: in.Languages,
		IntroVideoURL: in.IntroVideoURL, TeachingStyle: in.TeachingStyle,
	})
	if err != nil {
		fail(c, err)
		return
	}
	ok(c, t)
}

func (h *Handler) AddService(c *gin.Context) {
	var in struct {
		OfficialServiceID uint   `json:"official_service_id" binding:"required"`
		Duration          int    `json:"duration" binding:"required"`
		Price             int64  `json:"price" binding:"required"`
		Title             string `json:"title"` // deprecated: title always comes from the official catalog
	}
	if err := c.ShouldBindJSON(&in); err != nil {
		fail(c, domain.ErrValidation)
		return
	}
	service := &domain.Service{OfficialServiceID: &in.OfficialServiceID, Duration: in.Duration, Price: in.Price}
	out, err := h.Teacher.AddService(c, userID(c), service)
	if err != nil {
		fail(c, err)
		return
	}
	created(c, out)
}

func (h *Handler) UpdateService(c *gin.Context) {
	var in struct {
		OfficialServiceID *uint   `json:"official_service_id"`
		Duration          *int    `json:"duration"`
		Price             *int64  `json:"price"`
		Active            *bool   `json:"active"`
		Title             *string `json:"title"` // deprecated: title always comes from the official catalog
	}
	if err := c.ShouldBindJSON(&in); err != nil {
		fail(c, domain.ErrValidation)
		return
	}
	if in.OfficialServiceID == nil && in.Duration == nil && in.Price == nil {
		if in.Active == nil {
			fail(c, domain.ErrValidation)
			return
		}
		if err := h.Teacher.ToggleServiceActive(c, userID(c), paramID(c), *in.Active); err != nil {
			fail(c, err)
			return
		}
		ok(c, gin.H{"active": *in.Active})
		return
	}
	service := &domain.Service{ID: paramID(c), Active: true}
	if in.OfficialServiceID != nil {
		service.OfficialServiceID = in.OfficialServiceID
	}
	if in.Duration != nil {
		service.Duration = *in.Duration
	}
	if in.Price != nil {
		service.Price = *in.Price
	}
	if err := h.Teacher.UpdateService(c, userID(c), service); err != nil {
		fail(c, err)
		return
	}
	ok(c, gin.H{"updated": true})
}

func (h *Handler) DeleteService(c *gin.Context) {
	if err := h.Teacher.DeleteService(c, userID(c), paramID(c)); err != nil {
		fail(c, err)
		return
	}
	ok(c, gin.H{"deleted": true})
}

// GetOnlineServices handles GET /teacher/online-services — the three online
// session offerings (voice/text/video) with their saved duration/price/active.
func (h *Handler) GetOnlineServices(c *gin.Context) {
	items, err := h.Teacher.OnlineServices(c, userID(c))
	if err != nil {
		fail(c, err)
		return
	}
	ok(c, gin.H{"services": items})
}

// PutOnlineService handles PUT /teacher/online-services/:mode — creates or
// updates the bookable service row behind one session mode (voice/text/
// video/in_person). The title is fixed by the server; the teacher only sets
// duration/price/active (plus the meeting address for in_person).
func (h *Handler) PutOnlineService(c *gin.Context) {
	mode := domain.SessionMode(strings.ToLower(strings.TrimSpace(c.Param("mode"))))
	var in struct {
		Duration int    `json:"duration" binding:"required"`
		Price    int64  `json:"price"`
		Active   *bool  `json:"active"`
		Address  string `json:"address"`
	}
	if err := c.ShouldBindJSON(&in); err != nil {
		fail(c, domain.ErrValidation)
		return
	}
	active := true
	if in.Active != nil {
		active = *in.Active
	}
	items, err := h.Teacher.UpsertOnlineService(c, userID(c), mode, in.Duration, in.Price, active, in.Address)
	if err != nil {
		fail(c, err)
		return
	}
	ok(c, gin.H{"services": items})
}
