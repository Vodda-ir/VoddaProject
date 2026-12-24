package usecase

import (
	"context"
	"fmt"
	"log"
	"time"
	"vodda/backend/internal/domain"
)

func (uc *BotUsecase) SessionToken(ctx context.Context, provider, chatID string) (*BotSession, error) {
	link, err := uc.links.ActiveByChat(ctx, provider, chatID)
	if err == domain.ErrNotFound {
		return nil, domain.ErrForbidden
	}
	if err != nil {
		return nil, err
	}
	user, err := uc.users.ByID(ctx, link.UserID)
	if err != nil || user == nil || !user.Active {
		return nil, domain.ErrForbidden
	}
	tkn, err := uc.tokens.Generate(user.ID, user.Role)
	if err != nil {
		return nil, err
	}
	return &BotSession{Token: tkn, Name: displayName(user), Role: string(user.Role)}, nil
}

// ── یادآور جلسات (تیکر سراسری) ───────────────────────────────────────────

// RemindersSweep runs every minute from the server ticker and queues the
// 24h/1h reminders for confirmed sessions. Dedup keys make it idempotent.
// The same sweep drives the morning digest and the weekly teacher report.
func (uc *BotUsecase) RemindersSweep(ctx context.Context) error {
	now := time.Now().UTC()

	if err := uc.sweepWindow(ctx, now.Add(time.Hour), now.Add(24*time.Hour), "24h",
		"یادآوری جلسه وُدّا"); err != nil {
		return err
	}
	if err := uc.sweepWindow(ctx, now, now.Add(time.Hour), "1h",
		"جلسهٔ وُدّا نزدیک است"); err != nil {
		return err
	}
	if err := uc.DailyDigestSweep(ctx, now); err != nil {
		log.Printf("bot daily digest: %v", err)
	}
	return uc.WeeklyReportSweep(ctx, now)
}

func (uc *BotUsecase) sweepWindow(ctx context.Context, from, to time.Time, window, headline string) error {
	sessions, err := uc.sessions.UpcomingBetween(ctx, from, to)
	if err != nil {
		return err
	}
	for _, s := range sessions {
		for _, userID := range []uint{s.LearnerID, s.TeacherID} {
			link, err := uc.links.ActiveByUser(ctx, userID, domain.BotProviderBale)
			if err != nil || link == nil {
				continue
			}
			dedup := fmt.Sprintf("bot_reminder_%s_%d_%d", window, s.ID, link.ID)
			role := "قرآن‌آموز"
			isTeacher := s.TeacherID == userID
			if isTeacher {
				role = "استاد"
			}
			appURL := "https://app.vodda.ir/app/sessions"
			text := headline +
				"\nجلسهٔ «" + s.Title + "»" +
				"\nنقش شما: " + role +
				"\nساعت شروع: " + tehranClock(s.ScheduledAt) + " (به وقت تهران)" +
				"\n\nورود به کلاس از اپ وُدّا: " + appURL
			d := &domain.BotCardData{
				Title: headline,
				Icon:  "sessions",
				Rows: [][]string{
					{"📖 جلسه: ", s.Title},
					{"🆔 کد جلسه: ", toFa(int64(s.ID))},
					{"👤 نقش شما: ", role},
					{"🕐 ساعت شروع: ", toFaDigits(s.ScheduledAt.In(tehranZone()).Format("15:04")) + " (تهران)"},
					{"", "راهنما: اتاق کلاس ۱۵ دقیقه پیش از شروع باز می‌شود؛ چند دقیقه زودتر آماده باشید."},
				},
				Footer: "🎥 ورود از اپ وُدّا → جلسات → همین جلسه. اگر مشکل در برگزاری داشتید، کمکِ جلسهٔ فوری و تماس تصویری بله در دسترس است.",
				Buttons: []domain.BotButton{
					{Label: "🎥 ورود به کلاس", URL: appURL},
					{Label: "🆘 مشکل در برگزاری؟", Callback: fmt.Sprintf("vcask:%d", s.ID)},
				},
			}
			uc.enqueueCard(ctx, link.ChatID, domain.BotKindSessionReminder, text, d.Marshal(), &dedup)
		}
	}
	return nil
}

// SessionTokenForUser issues the standard short-lived user JWT (mini app).
func (uc *BotUsecase) SessionTokenForUser(ctx context.Context, user *domain.User) (string, error) {
	if user == nil || !user.Active {
		return "", domain.ErrForbidden
	}
	return uc.tokens.Generate(user.ID, user.Role)
}

// UserName exports the display-name helper for HTTP handlers.
func (uc *BotUsecase) UserName(u *domain.User) string {
	if u == nil {
		return ""
	}
	return displayName(u)
}

// ── خلاصهٔ حساب برای «حساب من» ربات ──────────────────────────────────────

type BotDigestUpcoming struct {
	ID          uint   `json:"id"`
	Title       string `json:"title"`
	ScheduledAt string `json:"scheduled_at"`
	Status      string `json:"status"`
}

type BotDigest struct {
	Name                string              `json:"name"`
	Role                string              `json:"role"`
	WalletBalance       *int64              `json:"wallet_balance,omitempty"`
	UnseenRequests      int                 `json:"unseen_requests,omitempty"`
	UnreadNotifications int                 `json:"unread_notifications,omitempty"`
	Upcoming            []BotDigestUpcoming `json:"upcoming,omitempty"`
	// AdminPending — جمع موردهای در انتظار رسیدگی پنل مدیریت (فقط نقش ادمین).
	AdminPending *AdminSummary `json:"admin_pending,omitempty"`
}
