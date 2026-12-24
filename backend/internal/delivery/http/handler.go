package http

import (
	"errors"
	"fmt"
	"io"
	"os"
	"path/filepath"
	"strconv"
	"time"

	"github.com/gin-gonic/gin"

	"vodda/backend/internal/domain"
	"vodda/backend/internal/usecase"
)

// Handler bundles all usecases consumed by the HTTP layer.
type Handler struct {
	Auth         *usecase.AuthUsecase
	User         *usecase.UserUsecase
	LearnerStats *usecase.LearnerAnalyticsUsecase
	Teacher      *usecase.TeacherUsecase
	Session      *usecase.SessionUsecase
	Dispatch     *usecase.DispatchUsecase
	Ceremony     *usecase.CeremonyUsecase
	Wallet       *usecase.WalletUsecase
	Payment      *usecase.PaymentUsecase
	Review       *usecase.ReviewUsecase
	Admin        *usecase.AdminUsecase
	Blog         *usecase.BlogUsecase
	// Challenge سامانهٔ چالش‌های قرآنی (فقط مدیر ادمین می‌سازد؛ داوری
	// سه‌منبعی: مخاطبان، اساتید داور، مدیریت) و امتیاز اینستاقرآن.
	Challenge *usecase.ChallengeUsecase
	Notif     domain.NotificationRepository
	Live      *LiveHub
	// BBB drives the BigBlueButton classroom (اشتراک بیگ‌بلوباتن ایران);
	// nil keeps the feature off without touching the built-in live room.
	BBB *usecase.BbbUsecase
	// Dispute صف اختلاف جلسات (بند ۱۰) — ثبت از سمت طرفین و رسیدگی ادمین.
	Dispute *usecase.DisputeUsecase
	// Learning آزمون تعیین‌سطح و پروفایل یادگیری (بند ۴).
	Learning *usecase.LearningUsecase
	// Course ساختار دوره، ثبت‌نام و پیشرفت (بند ۳).
	Course *usecase.CourseUsecase
	// Resources کتابخانهٔ منابع آموزشی (بند ۹).
	Resources *usecase.ResourceUsecase
	// Bot پیام‌رسان (بله) — پیوند حساب، صف خروجی و نشست موقت؛ nil یعنی خاموش.
	Bot *usecase.BotUsecase
	// BotUsername — یوزرنیم ربات بله برای ساخت لینک‌های عمق (ble.ir/<user>).
	BotUsername string
	// FrontendBase is the public frontend origin the Google login callback
	// redirects into (normally FRONTEND_BASE_URL).
	FrontendBase string
}

func paramID(c *gin.Context) uint {
	id, _ := strconv.ParseUint(c.Param("id"), 10, 64)
	return uint(id)
}

func queryInt(c *gin.Context, key string, def int) int {
	if v := c.Query(key); v != "" {
		if n, err := strconv.Atoi(v); err == nil {
			return n
		}
	}
	return def
}

func (h *Handler) RequestOTP(c *gin.Context) {
	var in struct {
		Mobile string `json:"mobile" binding:"required"`
	}
	if err := c.ShouldBindJSON(&in); err != nil {
		fail(c, domain.ErrValidation)
		return
	}
	if err := h.Auth.RequestOTP(c, in.Mobile); err != nil {
		fail(c, err)
		return
	}
	ok(c, gin.H{"sent": true})
}

func (h *Handler) VerifyOTP(c *gin.Context) {
	var in struct {
		Mobile string `json:"mobile" binding:"required"`
		Code   string `json:"code" binding:"required"`
	}
	if err := c.ShouldBindJSON(&in); err != nil {
		fail(c, domain.ErrValidation)
		return
	}
	res, err := h.Auth.VerifyOTP(c, in.Mobile, in.Code)
	if err != nil {
		fail(c, err)
		return
	}
	ok(c, res)
}

func (h *Handler) Me(c *gin.Context) {
	u, err := h.User.Me(c, userID(c))
	if err != nil {
		fail(c, err)
		return
	}
	ok(c, u)
}

// MeAnalytics serves the personal learning analytics of the authenticated user.
func (h *Handler) MeAnalytics(c *gin.Context) {
	stats, err := h.LearnerStats.Overview(c, userID(c), queryInt(c, "days", 30))
	if err != nil {
		fail(c, err)
		return
	}
	ok(c, stats)
}

func (h *Handler) UpdateMe(c *gin.Context) {
	uid := userID(c)
	in := usecase.UpdateProfileInput{}
	var savedAvatar string

	if c.ContentType() == "multipart/form-data" {
		in.Name = c.PostForm("name")
		in.City = c.PostForm("city")
		in.Bio = c.PostForm("bio")

		file, header, err := c.Request.FormFile("avatar")
		if err == nil {
			defer file.Close()
			uploadDir := "uploads/avatars"
			if err := os.MkdirAll(uploadDir, 0o755); err != nil {
				fail(c, domain.ErrInternal)
				return
			}
			ext := filepath.Ext(header.Filename)
			if ext == "" {
				ext = ".jpg"
			}
			filename := fmt.Sprintf("%d_%d%s", uid, time.Now().UnixNano(), ext)
			savePath := filepath.Join(uploadDir, filename)
			dst, err := os.OpenFile(savePath, os.O_WRONLY|os.O_CREATE|os.O_EXCL, 0o644)
			if err != nil {
				fail(c, domain.ErrInternal)
				return
			}
			_, copyErr := io.Copy(dst, file)
			closeErr := dst.Close()
			if copyErr != nil || closeErr != nil {
				_ = os.Remove(savePath)
				fail(c, domain.ErrInternal)
				return
			}
			savedAvatar = savePath
			in.AvatarURL = "/" + filepath.ToSlash(savePath)
		} else if !errors.Is(err, os.ErrNotExist) && !errors.Is(err, io.EOF) {
			// Missing avatar is valid; malformed multipart is not.
			if err != nil && err.Error() != "http: no such file" {
				fail(c, domain.ErrValidation)
				return
			}
		}
	} else {
		var jsonIn struct {
			Name      string `json:"name"`
			City      string `json:"city"`
			Bio       string `json:"bio"`
			AvatarURL string `json:"avatar_url"`
		}
		if err := c.ShouldBindJSON(&jsonIn); err != nil {
			fail(c, domain.ErrValidation)
			return
		}
		in.Name = jsonIn.Name
		in.City = jsonIn.City
		in.Bio = jsonIn.Bio
		in.AvatarURL = jsonIn.AvatarURL
	}

	u, err := h.User.UpdateProfile(c, uid, in)
	if err != nil {
		if savedAvatar != "" {
			_ = os.Remove(savedAvatar)
		}
		fail(c, err)
		return
	}
	ok(c, u)
}

func (h *Handler) BecomeTeacher(c *gin.Context) {
	var in struct {
		Field   string   `json:"field" binding:"required"`
		Tag     string   `json:"tag"`
		Level   string   `json:"level"`
		City    string   `json:"city"`
		Bio     string   `json:"bio" binding:"required"`
		Skills  []string `json:"skills"`
		Price30 int64    `json:"price30" binding:"required"`
		Price60 int64    `json:"price60"`
		Female  bool     `json:"female"`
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
	t, err := h.User.BecomeTeacher(c, userID(c), usecase.BecomeTeacherInput{
		Field: in.Field, Tag: in.Tag, Level: in.Level, City: in.City,
		Bio: in.Bio, Skills: in.Skills, Price30: in.Price30, Price60: in.Price60,
		Female:    in.Female,
		Education: in.Education, Certificates: in.Certificates,
		ExperienceYears: in.ExperienceYears, Languages: in.Languages,
		IntroVideoURL: in.IntroVideoURL, TeachingStyle: in.TeachingStyle,
	})
	if err != nil {
		fail(c, err)
		return
	}
	created(c, t)
}

func (h *Handler) Notifications(c *gin.Context) {
	notifications, err := h.Notif.ForUser(c, userID(c), queryInt(c, "limit", 30))
	if err != nil {
		fail(c, err)
		return
	}
	ok(c, notifications)
}

func (h *Handler) ReadNotification(c *gin.Context) {
	if err := h.Notif.MarkRead(c, userID(c), paramID(c)); err != nil {
		fail(c, err)
		return
	}
	ok(c, gin.H{"read": true})
}
