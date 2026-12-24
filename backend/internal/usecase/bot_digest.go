package usecase

import (
	"context"
	"encoding/json"
	"log"
	"strings"
	"time"
	"vodda/backend/internal/domain"
)

func (uc *BotUsecase) Digest(ctx context.Context, provider, chatID string) (*BotDigest, error) {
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

	digest := &BotDigest{Name: displayName(user), Role: string(user.Role)}
	balance := user.Wallet
	digest.WalletBalance = &balance

	// اعلان‌های نخوانده (روی آخرین ۳۰ مورد).
	if uc.notifs != nil {
		notes, err := uc.notifs.ForUser(ctx, user.ID, 30)
		if err == nil {
			for i := range notes {
				if !notes[i].Read {
					digest.UnreadNotifications++
				}
			}
		}
	}

	now := time.Now().UTC()
	if user.Role == domain.RoleAdmin && uc.admin != nil {
		if summary, err := uc.admin.Summary(ctx); err == nil {
			digest.AdminPending = summary
		}
	}
	if user.Role == domain.RoleTeacher && uc.teachers != nil {
		if t, err := uc.teachers.ByUserID(ctx, user.ID); err == nil && t != nil {
			pending, err := uc.sessions.ForTeacher(ctx, t.ID, []domain.SessionStatus{domain.SessionPending})
			if err == nil {
				digest.UnseenRequests = len(pending)
			}
		}
	}

	sessions, err := uc.sessions.ForLearner(ctx, user.ID, "upcoming")
	if err == nil {
		for _, s := range sessions {
			if !s.ScheduledAt.After(now) {
				continue
			}
			digest.Upcoming = append(digest.Upcoming, BotDigestUpcoming{
				ID:          s.ID,
				Title:       s.Title,
				ScheduledAt: s.ScheduledAt.Format("2006-01-02T15:04Z"),
				Status:      string(s.Status),
			})
			if len(digest.Upcoming) == 3 {
				break
			}
		}
	}
	return digest, nil
}

// displayName falls back to a masked mobile when the user has no name yet.
func displayName(u *domain.User) string {
	name := strings.TrimSpace(u.Name)
	if name != "" {
		return name
	}
	if u.Mobile != "" {
		return maskMobile(u.Mobile)
	}
	return "کاربر وُدّا"
}

// ── موتور گزارش‌محور (فاز B) ─────────────────────────────────────────────
// هر رویداد حساب — جلسات، مالی، فراخوان، پشتیبانی — به‌صورت کارت ساخت‌یافته
// به صف بله می‌رود؛ کاربر از «تنظیمات» کدام دسته‌ها را می‌خواهد انتخاب می‌کند.

// kindCategory maps outbox kinds to a prefs category ("" = always allowed).
var kindCategory = map[string]string{
	domain.BotKindOTP:             "otp",
	domain.BotKindLoginAlert:      "otp",
	domain.BotKindSessionRequest:  "sessions",
	domain.BotKindSessionDecided:  "sessions",
	domain.BotKindSessionDone:     "sessions",
	domain.BotKindSessionReminder: "sessions",
	domain.BotKindVCFallback:      "sessions",
	domain.BotKindDailyDigest:     "sessions",
	domain.BotKindWeeklyReport:    "sessions",
	domain.BotKindPayment:         "financial",
	domain.BotKindWallet:          "financial",
	domain.BotKindSettlement:      "financial",
	domain.BotKindDispatch:        "dispatch",
	domain.BotKindCeremony:        "dispatch",
	domain.BotKindSupport:         "support",
}

func parsePrefs(raw string) map[string]bool {
	if raw == "" {
		return nil
	}
	var m map[string]bool
	if err := json.Unmarshal([]byte(raw), &m); err != nil {
		return nil
	}
	return m
}

func allowedByPrefs(prefs map[string]bool, kind string) bool {
	cat, ok := kindCategory[kind]
	if !ok || cat == "" {
		return true
	}
	if len(prefs) == 0 {
		return true
	}
	v, present := prefs[cat]
	return !present || v
}

// NotifyCard is the public fanout hook: renders the card into the outbox of
// every active Bale link of the user. Best-effort and pref-gated.
func (uc *BotUsecase) NotifyCard(ctx context.Context, userID uint, kind string, d *domain.BotCardData) {
	link, err := uc.links.ActiveByUser(ctx, userID, domain.BotProviderBale)
	if err != nil || link == nil {
		return
	}
	if !allowedByPrefs(parsePrefs(link.Prefs), kind) {
		return
	}
	text := fallbackTextOf(d)
	uc.enqueueCard(ctx, link.ChatID, kind, text, d.Marshal(), nil)
}

func fallbackTextOf(d *domain.BotCardData) string {
	if d == nil {
		return ""
	}
	var b strings.Builder
	if d.Title != "" {
		b.WriteString(d.Title)
		b.WriteString("\n")
	}
	for _, r := range d.Rows {
		if len(r) == 0 {
			b.WriteString("\n")
			continue
		}
		if len(r) == 1 {
			b.WriteString(r[0])
		} else {
			b.WriteString(strings.TrimSpace(r[0]) + " " + r[1])
		}
		b.WriteString("\n")
	}
	return strings.TrimSpace(b.String())
}

func (uc *BotUsecase) enqueueCard(ctx context.Context, chatID, kind, text, data string, dedup *string) {
	msg := &domain.BotOutbox{
		Provider: domain.BotProviderBale,
		ChatID:   chatID,
		Kind:     kind,
		Text:     text,
		Data:     data,
		DedupKey: dedup,
	}
	if err := uc.links.Enqueue(ctx, msg); err == domain.ErrDuplicate {
		return
	} else if err != nil {
		log.Printf("bot enqueue: %v", err)
	}
}

// ── اتصال با لینک عمق (بدون اشتراک شماره) ────────────────────────────────

const scopeBotLink = "botlink"
const scopeBotVC = "botvc"
const scopeBotMini = "botmini"
