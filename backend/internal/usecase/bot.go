package usecase

import (
	"context"
	"fmt"
	"log"
	"strings"
	"time"

	"vodda/backend/internal/config"
	"vodda/backend/internal/domain"
	"vodda/backend/internal/platform/token"
)

// BotNotifier is the optional hook the auth flow uses to deliver OTP codes
// and login alerts through messenger bots (بله first). Delivery failures
// must never block the auth flow itself.
type BotNotifier interface {
	NotifyOTP(ctx context.Context, phone, code string)
	NotifyLogin(ctx context.Context, userID uint, mobile string)
}

// BotUsecase implements account linking, the pull-based outbox, OTP/login
// delivery, session reminders and the bot digest for messenger services.
// The bot service (ops/bale-bot) polls /bot/events with a cursor and sends
// the stored texts, so all wording stays server-side.
type BotUsecase struct {
	links    domain.BotLinkRepository
	users    domain.UserRepository
	teachers domain.TeacherRepository
	sessions domain.SessionRepository
	notifs   domain.NotificationRepository
	tokens   *token.Manager
	cfg      *config.Config
}

// NewBotUsecase wires the bot usecase. notifications may be nil.
func NewBotUsecase(
	links domain.BotLinkRepository,
	users domain.UserRepository,
	teachers domain.TeacherRepository,
	sessions domain.SessionRepository,
	notifs domain.NotificationRepository,
	tokens *token.Manager,
	cfg *config.Config,
) *BotUsecase {
	return &BotUsecase{
		links: links, users: users, teachers: teachers,
		sessions: sessions, notifs: notifs, tokens: tokens, cfg: cfg,
	}
}

// Ensure BotUsecase satisfies the auth hook interface.
var _ BotNotifier = (*BotUsecase)(nil)

// ── رندر متن ─────────────────────────────────────────────────────────────

// tehranZone is fixed at +03:30 — Iran has had no DST since 2022.
func tehranZone() *time.Location { return time.FixedZone("Asia/Tehran", 3*3600+30*60) }

var faDigits = [...]rune{'۰', '۱', '۲', '۳', '۴', '۵', '۶', '۷', '۸', '۹'}

// toFaDigits maps ASCII digits in a string to Persian digits.
func toFaDigits(s string) string {
	b := []rune(s)
	for i, r := range b {
		if r >= '0' && r <= '9' {
			b[i] = faDigits[r-'0']
		}
	}
	return string(b)
}

func toFa(v int64) string {
	return toFaDigits(fmt.Sprintf("%d", v))
}

func tehranClock(t time.Time) string {
	in := t.In(tehranZone())
	return toFaDigits(fmt.Sprintf("%02d:%02d", in.Hour(), in.Minute()))
}

// ── پیوند حساب ───────────────────────────────────────────────────────────

// BotLinkResult is the answer of POST /bot/link.
type BotLinkResult struct {
	Status string `json:"status"` // linked | user_not_found
	Name   string `json:"name,omitempty"`
	Role   string `json:"role,omitempty"`
}

// Link binds a messenger chat to the account owning the phone number.
func (uc *BotUsecase) Link(ctx context.Context, provider, chatID, phone string) (*BotLinkResult, error) {
	provider = strings.TrimSpace(provider)
	chatID = strings.TrimSpace(chatID)
	phone = normalizeMobile(phone)
	if provider == "" || chatID == "" || !validMobile(phone) {
		return nil, domain.ErrValidation
	}
	user, err := uc.users.ByMobile(ctx, phone)
	if err == domain.ErrNotFound {
		return &BotLinkResult{Status: "user_not_found"}, nil
	}
	if err != nil {
		return nil, err
	}
	if !user.Active {
		return &BotLinkResult{Status: "user_not_found"}, nil
	}
	link := &domain.BotLink{UserID: user.ID, Provider: provider, ChatID: chatID, Phone: phone}
	if err := uc.links.UpsertLink(ctx, link); err != nil {
		return nil, err
	}
	log.Printf("bot link: provider=%s user=%d chat=%s", provider, user.ID, chatID)
	return &BotLinkResult{Status: "linked", Name: displayName(user), Role: string(user.Role)}, nil
}

// Unlink disconnects a chat.
func (uc *BotUsecase) Unlink(ctx context.Context, provider, chatID string) error {
	if strings.TrimSpace(provider) == "" || strings.TrimSpace(chatID) == "" {
		return domain.ErrValidation
	}
	return uc.links.RevokeChat(ctx, provider, chatID)
}

// BotLookup answers GET /bot/lookup/:chatID.
type BotLookup struct {
	Linked bool   `json:"linked"`
	UserID uint   `json:"user_id,omitempty"`
	Name   string `json:"name,omitempty"`
	Role   string `json:"role,omitempty"`
}

func (uc *BotUsecase) Lookup(ctx context.Context, provider, chatID string) (*BotLookup, error) {
	link, err := uc.links.ActiveByChat(ctx, provider, chatID)
	if err == domain.ErrNotFound {
		return &BotLookup{Linked: false}, nil
	}
	if err != nil {
		return nil, err
	}
	user, err := uc.users.ByID(ctx, link.UserID)
	if err != nil || user == nil || !user.Active {
		// Link points to a gone/deactivated account — drop it.
		_ = uc.links.RevokeChat(ctx, provider, chatID)
		return &BotLookup{Linked: false}, nil
	}
	return &BotLookup{Linked: true, UserID: user.ID, Name: displayName(user), Role: string(user.Role)}, nil
}

// ── خروجی OTP و اعلان ورود (قلاب احراز هویت) ─────────────────────────────

// NotifyOTP queues the OTP code for every chat linked to the phone number.
func (uc *BotUsecase) NotifyOTP(ctx context.Context, phone, code string) {
	links, err := uc.links.ActiveByPhone(ctx, normalizeMobile(phone), domain.BotProviderBale)
	if err != nil {
		log.Printf("bot otp lookup: %v", err)
		return
	}
	for _, link := range links {
		text := "کد ورود وُدّا: " + toFaDigits(code) +
			"\nاعتبار: " + toFa(int64(uc.cfg.OTPExpiration.Minutes())) + " دقیقه" +
			"\n\nاگر درخواست کد را نداده‌ای، این پیام را نادیده بگیر."
		uc.enqueue(ctx, link.ChatID, domain.BotKindOTP, text, nil)
	}
}

// NotifyLogin queues a non-blocking login alert to the user's linked chat.
func (uc *BotUsecase) NotifyLogin(ctx context.Context, userID uint, mobile string) {
	link, err := uc.links.ActiveByUser(ctx, userID, domain.BotProviderBale)
	if err != nil {
		return // بدون پیوند یا خطای جزئی — هشدار ورود اختیاری است.
	}
	masked := maskMobile(mobile)
	text := "ورود موفق به حساب وُدّا با شمارهٔ " + masked +
		" در ساعت " + tehranClock(time.Now()) + ".\n" +
		"اگر خودت نبودی، از طریق پشتیبانی وُدّا اطلاع بده."
	uc.enqueue(ctx, link.ChatID, domain.BotKindLoginAlert, text, nil)
}

// enqueue inserts into the outbox; failures are logged, never fatal — the
// bot layer is strictly best-effort on the backend side.
func (uc *BotUsecase) enqueue(ctx context.Context, chatID, kind, text string, dedup *string) {
	msg := &domain.BotOutbox{
		Provider: domain.BotProviderBale,
		ChatID:   chatID,
		Kind:     kind,
		Text:     text,
		DedupKey: dedup,
	}
	if err := uc.links.Enqueue(ctx, msg); err == domain.ErrDuplicate {
		return
	} else if err != nil {
		log.Printf("bot enqueue: %v", err)
	}
}

// ── صف خروجی (pull توسط سرویس ربات) ──────────────────────────────────────

// BotEvents answers GET /bot/events.
type BotEvents struct {
	Events []outboxItem `json:"events"`
	Cursor uint         `json:"cursor"`
}

type outboxItem struct {
	ID     uint   `json:"id"`
	ChatID string `json:"chat_id"`
	Kind   string `json:"kind"`
	Text   string `json:"text"`
}

func (uc *BotUsecase) Events(ctx context.Context, provider string, cursor uint, limit int) (*BotEvents, error) {
	msgs, err := uc.links.Pending(ctx, provider, cursor, limit)
	if err != nil {
		return nil, err
	}
	events := make([]outboxItem, 0, len(msgs))
	for _, m := range msgs {
		events = append(events, outboxItem{ID: m.ID, ChatID: m.ChatID, Kind: m.Kind, Text: m.Text})
	}
	latest := cursor
	if len(msgs) > 0 {
		latest = msgs[len(msgs)-1].ID
	} else if top, err := uc.links.LatestID(ctx, provider); err == nil && top > cursor {
		// صف خالی است ولی شناسه‌ها جلوتر رفته‌اند — کرسر برابر آخرین شناسه.
		latest = top
	} else if err != nil {
		return nil, err
	}
	return &BotEvents{Events: events, Cursor: latest}, nil
}

// Ack marks a batch as sent (or failed) after the bot attempted delivery.
func (uc *BotUsecase) Ack(ctx context.Context, ids []uint, success bool) error {
	status := domain.BotOutboxSent
	if !success {
		status = domain.BotOutboxFailed
	}
	return uc.links.MarkSettled(ctx, ids, status)
}

// ── نشست موقت برای اکشن‌های دوطرفه ───────────────────────────────────────

// BotSession answers POST /bot/session with a short-lived user JWT.
type BotSession struct {
	Token string `json:"token"`
	Name  string `json:"name"`
	Role  string `json:"role"`
}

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
func (uc *BotUsecase) RemindersSweep(ctx context.Context) error {
	now := time.Now().UTC()

	if err := uc.sweepWindow(ctx, now.Add(time.Hour), now.Add(24*time.Hour), "24h",
		"یادآوری جلسه وُدّا"); err != nil {
		return err
	}
	return uc.sweepWindow(ctx, now, now.Add(time.Hour), "1h",
		"جلسهٔ وُدّا نزدیک است")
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
			if s.TeacherID == userID {
				role = "استاد"
			}
			text := headline +
				"\n──────────\n" +
				"جلسهٔ «" + s.Title + "»" +
				"\nنقش شما: " + role +
				"\nساعت شروع: " + tehranClock(s.ScheduledAt) + " (به وقت تهران)" +
				"\n\nورود به کلاس از اپ وُدّا: https://app.vodda.ir/app/sessions"
			uc.enqueue(ctx, link.ChatID, domain.BotKindSessionReminder, text, &dedup)
		}
	}
	return nil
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
}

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
