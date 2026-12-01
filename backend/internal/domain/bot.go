package domain

import (
	"context"
	"encoding/json"
	"time"
)

// BotProvider identifies a messenger platform. بله (Bale) is the first.
const BotProviderBale = "bale"

// Bot link/outbox statuses.
const (
	BotLinkStatusActive  = "active"
	BotLinkStatusRevoked = "revoked"

	BotOutboxPending = "pending"
	BotOutboxSent    = "sent"
	BotOutboxFailed  = "failed"
)

// Bot outbox message kinds — rendered texts are stored, so the bot service
// stays a dumb renderer and all wording stays server-side.
const (
	BotKindOTP             = "otp"
	BotKindLoginAlert      = "login_alert"
	BotKindSessionReminder = "session_reminder"
	BotKindNotification    = "notification"
	BotKindLinkWelcome     = "link_welcome"

	// گزارش‌محور — فاز گزارش‌های کارت‌دار با دکمه
	BotKindSessionRequest = "session_request"
	BotKindSessionDecided = "session_decided"
	BotKindSessionDone    = "session_done"
	BotKindPayment        = "payment"
	BotKindWallet         = "wallet"
	BotKindSettlement     = "settlement"
	BotKindDispatch       = "dispatch"
	BotKindCeremony       = "ceremony"
	BotKindSupport        = "support"
	BotKindVCFallback     = "vc_fallback"
	BotKindDailyDigest    = "daily_digest"
	BotKindWeeklyReport   = "weekly_report"

	// برگزاری جلسه در بله — کارت پیشنهاد/تأیید + کارت حامل مخاطب تماس
	BotKindBaleCall        = "bale_call"
	BotKindBaleCallContact = "bale_call_contact"

	// رسیدگی اختلاف جلسات — کارت کامل نتیجه با متن رأی و مبالغ
	BotKindDispute = "dispute"
	// پیام‌های بخش‌محور مدیریت — کادر 🛡️ متمایز برای حساب ادمین در بله
	BotKindAdminNotice = "admin_notice"
)

// BotButton is one action button of a rich card: inline callback,
// external URL, or jump to a bot section (s = callback route of the bot).
type BotButton struct {
	Label    string `json:"l,omitempty"`
	Callback string `json:"cb,omitempty"`
	URL      string `json:"u,omitempty"`
	Section  string `json:"s,omitempty"`
}

// BotCardContact is the optional contact-delivery payload of a rich card:
// the bot renders the card text, then sends this contact so the other party
// is one tap away for the Bale voice/video call.
type BotCardContact struct {
	Name  string `json:"name"`
	Phone string `json:"phone"`
}

// BotCardData is the structured, layout-agnostic payload of a rich bot card.
// The bot renders t/r/f with the shared design system and builds the keyboard
// from b. Text stays the plain fallback for older bot versions.
type BotCardData struct {
	Title   string          `json:"t,omitempty"`
	Icon    string          `json:"i,omitempty"`
	Rows    [][]string      `json:"r,omitempty"`
	Footer  string          `json:"f,omitempty"`
	Buttons []BotButton     `json:"b,omitempty"`
	Contact *BotCardContact `json:"contact,omitempty"`
}

// Marshal renders the card data as compact JSON for the outbox Data column.
func (d *BotCardData) Marshal() string {
	if d == nil {
		return ""
	}
	b, err := json.Marshal(d)
	if err != nil {
		return ""
	}
	return string(b)
}

// BotLink binds a Vodda account to a messenger chat. One active link per
// (provider, chat) pair; a chat re-linking to another account revokes the
// previous row instead of mutating it, so history stays auditable.
type BotLink struct {
	ID       uint   `gorm:"primaryKey" json:"id"`
	UserID   uint   `gorm:"index;not null" json:"user_id"`
	Provider string `gorm:"size:16;uniqueIndex:idx_bot_provider_chat" json:"provider"`
	ChatID   string `gorm:"size:32;uniqueIndex:idx_bot_provider_chat" json:"chat_id"`
	Phone    string `gorm:"size:15;index" json:"-"`
	// Prefs gates report categories (sessions/financial/dispatch/support/otp)
	// as a JSON map[string]bool; empty means everything allowed.
	Prefs     string     `gorm:"size:255" json:"-"`
	Status    string     `gorm:"size:16;default:active;index" json:"status"`
	LinkedAt  time.Time  `json:"linked_at"`
	RevokedAt *time.Time `json:"revoked_at"`
}

// BotOutbox is the pull-based delivery queue consumed by the bot service via
// GET /bot/events. The bot polls with a cursor, sends each text to its chat,
// then acks the batch; nothing is pushed from the backend, so no inbound
// connectivity or extra port is required.
type BotOutbox struct {
	ID       uint   `gorm:"primaryKey" json:"id"`
	Provider string `gorm:"size:16;index" json:"provider"`
	ChatID   string `gorm:"size:32;index" json:"chat_id"`
	Kind     string `gorm:"size:32" json:"kind"`
	Text     string `gorm:"type:text" json:"text"`
	// Data carries the optional BotCardData JSON for rich, action-able cards.
	Data string `gorm:"type:text" json:"data,omitempty"`
	// DedupKey guards idempotent inserts (reminders/OTP retries). NULL
	// skips the uniqueness check — plain notifications always enqueue.
	DedupKey  *string    `gorm:"size:120;uniqueIndex" json:"dedup_key,omitempty"`
	Status    string     `gorm:"size:16;default:pending;index" json:"status"`
	CreatedAt time.Time  `json:"created_at"`
	SentAt    *time.Time `json:"sent_at"`
}

// BotLinkRepository persists account-to-chat bindings and the outgoing
// message queue consumed by messenger bot services.
type BotLinkRepository interface {
	// ActiveByChat returns the active link for a chat, ErrNotFound if none.
	ActiveByChat(ctx context.Context, provider, chatID string) (*BotLink, error)
	// ActiveByUser returns the active link of a user on a provider.
	ActiveByUser(ctx context.Context, userID uint, provider string) (*BotLink, error)
	// ActiveByPhone returns active links matching a normalized mobile.
	ActiveByPhone(ctx context.Context, phone, provider string) ([]*BotLink, error)
	// UpsertLink creates the link or re-activates/reattaches it (chat moves
	// to another account) while revoking conflicting active rows.
	UpsertLink(ctx context.Context, link *BotLink) error
	// RevokeChat deactivates every active link of the chat.
	RevokeChat(ctx context.Context, provider, chatID string) error
	// RevokeUser deactivates every active link of a user on a provider.
	RevokeUser(ctx context.Context, userID uint, provider string) error
	// ActiveLinks lists active links of a provider (digest sweeps).
	ActiveLinks(ctx context.Context, provider string, limit int) ([]*BotLink, error)
	// UpdatePrefs replaces the report-category prefs JSON of a link.
	UpdatePrefs(ctx context.Context, linkID uint, prefsJSON string) error

	// Enqueue stores an outgoing message. A non-nil DedupKey that already
	// exists returns ErrDuplicate and skips the insert.
	Enqueue(ctx context.Context, msg *BotOutbox) error
	// Pending returns pending messages with ID > cursor ordered by ID.
	Pending(ctx context.Context, provider string, cursor uint, limit int) ([]*BotOutbox, error)
	// LatestID returns the highest outbox ID (0 when empty) so the consumer
	// cursor can advance even with no pending rows.
	LatestID(ctx context.Context, provider string) (uint, error)
	// MarkSettled sets status + sent_at for the given IDs.
	MarkSettled(ctx context.Context, ids []uint, status string) error
}
