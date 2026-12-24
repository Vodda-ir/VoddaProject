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
	admin    *AdminUsecase
}

// WithAdmin attaches the admin usecase so a linked admin chat can pull the
// pending-work counters of every admin-panel section (red badges in bot).
func (uc *BotUsecase) WithAdmin(admin *AdminUsecase) *BotUsecase {
	uc.admin = admin
	return uc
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
