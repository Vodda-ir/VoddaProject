package domain

import (
	"context"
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
)

// BotLink binds a Vodda account to a messenger chat. One active link per
// (provider, chat) pair; a chat re-linking to another account revokes the
// previous row instead of mutating it, so history stays auditable.
type BotLink struct {
	ID        uint       `gorm:"primaryKey" json:"id"`
	UserID    uint       `gorm:"index;not null" json:"user_id"`
	Provider  string     `gorm:"size:16;uniqueIndex:idx_bot_provider_chat" json:"provider"`
	ChatID    string     `gorm:"size:32;uniqueIndex:idx_bot_provider_chat" json:"chat_id"`
	Phone     string     `gorm:"size:15;index" json:"-"`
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
