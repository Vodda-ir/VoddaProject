package usecase

import (
	"context"
	"fmt"
	"strings"
	"time"
	"vodda/backend/internal/domain"
)

func iconForRole(role string) string {
	if role == "استاد" {
		return "👨‍🏫"
	}
	return "👩‍🎓"
}

// tehranFullTime renders a session time as a readable Tehran string.
func tehranFullTime(t time.Time) string {
	return toFaDigits(t.In(tehranZone()).Format("02/01 15:04"))
}

// ── خلاصهٔ صبحگاهی و گزارش هفتگی ──────────────────────────────────────────

// DailyDigestSweep queues the morning digest for every linked user who has
// sessions today. Runs minute-gated at 08:00 Tehran.
func (uc *BotUsecase) DailyDigestSweep(ctx context.Context, now time.Time) error {
	tz := tehranZone()
	lt := now.In(tz)
	if lt.Hour() != 8 {
		return nil
	}
	dayStart := time.Date(lt.Year(), lt.Month(), lt.Day(), 0, 0, 0, 0, tz)
	dayEnd := dayStart.Add(24 * time.Hour)
	links, err := uc.links.ActiveLinks(ctx, domain.BotProviderBale, 2000)
	if err != nil {
		return err
	}
	for _, link := range links {
		dedup := fmt.Sprintf("bot_daily_%s_%d_%d", dayStart.Format("2006-01-02"), link.ID, link.UserID)
		user, err := uc.users.ByID(ctx, link.UserID)
		if err != nil || user == nil || !user.Active {
			continue
		}
		if !allowedByPrefs(parsePrefs(link.Prefs), domain.BotKindDailyDigest) {
			continue
		}
		var rows [][]string
		if user.Role == domain.RoleTeacher && uc.teachers != nil {
			if t, err := uc.teachers.ByUserID(ctx, user.ID); err == nil && t != nil {
				if sess, err := uc.sessions.ForTeacher(ctx, t.ID, []domain.SessionStatus{
					domain.SessionConfirmed, domain.SessionPending,
				}); err == nil {
					for _, s := range sess {
						if s.ScheduledAt.Before(dayEnd) && s.ScheduledAt.After(dayStart) {
							rows = append(rows,
								[]string{"📅 ", fmt.Sprintf("%s — %s", s.Title, tehranFullTime(s.ScheduledAt))},
								[]string{"🟡 وضعیت: ", sessionStatusFa(string(s.Status))},
							)
						}
					}
				}
				if pending, err := uc.sessions.ForTeacher(ctx, t.ID, []domain.SessionStatus{domain.SessionPending}); err == nil {
					n := 0
					for _, s := range pending {
						if s.ScheduledAt.After(now) {
							n++
						}
					}
					if n > 0 {
						rows = append(rows, []string{"📥 درخواست‌های بی‌پاسخ: ", toFa(int64(n))})
					}
				}
			}
		}
		if user.Role != domain.RoleTeacher {
			if sess, err := uc.sessions.ForLearner(ctx, user.ID, "upcoming"); err == nil {
				for _, s := range sess {
					if s.ScheduledAt.Before(dayEnd) && s.ScheduledAt.After(dayStart) {
						rows = append(rows,
							[]string{"📅 ", fmt.Sprintf("%s — %s", s.Title, tehranFullTime(s.ScheduledAt))},
							[]string{"🟡 وضعیت: ", sessionStatusFa(string(s.Status))},
						)
					}
				}
			}
		}
		if len(rows) == 0 {
			continue
		}
		d := &domain.BotCardData{
			Title:  "برنامهٔ امروز شما",
			Icon:   "today",
			Rows:   rows,
			Footer: "یادآور ۲۴ ساعت و ۱ ساعت پیش از هر جلسه هم ارسال می‌شود.",
		}
		section := "sessions"
		if user.Role == domain.RoleTeacher {
			section = "t_sessions"
		}
		d.Buttons = []domain.BotButton{
			{Label: "📅 جلسات من", Section: section},
			{Label: "🏠 منوی اصلی", Callback: "menu"},
		}
		uc.enqueueCard(ctx, link.ChatID, domain.BotKindDailyDigest, fallbackTextOf(d), d.Marshal(), &dedup)
	}
	return nil
}

// WeeklyReportSweep queues the teacher weekly report on Sundays 09:00 Tehran.
func (uc *BotUsecase) WeeklyReportSweep(ctx context.Context, now time.Time) error {
	tz := tehranZone()
	lt := now.In(tz)
	if lt.Hour() != 9 || lt.Weekday() != time.Sunday {
		return nil
	}
	weekStart := lt.AddDate(0, 0, -7)
	links, err := uc.links.ActiveLinks(ctx, domain.BotProviderBale, 2000)
	if err != nil {
		return err
	}
	for _, link := range links {
		dedup := fmt.Sprintf("bot_weekly_%s_%d_%d", lt.Format("2006-01-02"), link.ID, link.UserID)
		user, err := uc.users.ByID(ctx, link.UserID)
		if err != nil || user == nil || !user.Active {
			continue
		}
		if user.Role != domain.RoleTeacher || uc.teachers == nil {
			continue
		}
		if !allowedByPrefs(parsePrefs(link.Prefs), domain.BotKindWeeklyReport) {
			continue
		}
		t, err := uc.teachers.ByUserID(ctx, user.ID)
		if err != nil || t == nil {
			continue
		}
		done, err := uc.sessions.ForTeacher(ctx, t.ID, []domain.SessionStatus{domain.SessionDone})
		if err != nil {
			continue
		}
		count := 0
		earned := int64(0)
		for _, s := range done {
			if s.ScheduledAt.After(weekStart) {
				count++
				earned += s.Price - s.Price*int64(uc.cfg.PlatformCommissionPercent)/100
			}
		}
		rows := [][]string{
			{"✅ جلسات انجام‌شده: ", toFa(int64(count))},
			{"💰 درآمد هفته: ", fmt.Sprintf("%s تومان", toFaDigits(comma(earned)))},
			{"💳 موجودی کیف پول: ", fmt.Sprintf("%s تومان", toFaDigits(comma(user.Wallet)))},
		}
		d := &domain.BotCardData{
			Title:  "گزارش هفتگی استاد",
			Icon:   "stats",
			Rows:   rows,
			Footer: "بازگشت سرمایهٔ هفتهٔ شما؛ وُدّا همراه شماست.",
			Buttons: []domain.BotButton{
				{Label: "💳 کیف پول", Section: "wallet"},
				{Label: "📥 درخواست‌ها", Section: "t_inbox"},
			},
		}
		uc.enqueueCard(ctx, link.ChatID, domain.BotKindWeeklyReport, fallbackTextOf(d), d.Marshal(), &dedup)
	}
	return nil
}

func sessionStatusFa(s string) string {
	switch domain.SessionStatus(s) {
	case domain.SessionPending:
		return "در انتظار تأیید"
	case domain.SessionAwaitingPayment:
		return "در انتظار پرداخت"
	case domain.SessionConfirmed:
		return "تأییدشده"
	case domain.SessionDone:
		return "انجام‌شده"
	case domain.SessionCanceled:
		return "لغوشده"
	}
	return s
}

func comma(n int64) string {
	s := fmt.Sprintf("%d", n)
	if len(s) <= 3 {
		return s
	}
	var out []string
	for len(s) > 3 {
		out = append([]string{s[len(s)-3:]}, out...)
		s = s[:len(s)-3]
	}
	out = append([]string{s}, out...)
	return strings.Join(out, ",")
}
